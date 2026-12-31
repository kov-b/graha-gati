"""The MCP tools (ADR 0121): Graha Gati's engine for any MCP client, with no sign-up.

- **No key, no account, nothing stored.** Every tool works from what the call gives it (a birth, a day, a place, a
  name to search) and returns the engine's answer. Nothing is kept: no inputs, no results, and no log of either; the
  request log has the route ``/mcp`` and nothing else, and the SDK's own loggers, which would log whole requests at
  debug level, are held at warnings.
- **Served by the same process as the page** (``public_app.py``) at ``/mcp``, beside Ask: Streamable HTTP, stateless,
  JSON responses, the 2026-07-28 specification through the official SDK.
- **Limits per address and per instance, per minute** (``caps.MinuteCounts``): counted against a keyed hash of the
  address (an IPv6 one by its /64, ``visitor.limit_key``), forgotten the next minute. Over a limit, a tool call
  answers with a tool error saying when to try again, so the person's assistant can tell them; any other request is
  a 429 with ``Retry-After``.
- **Only the engine:** no tool calls a language model, and none reaches a database or another site.
"""

from __future__ import annotations

import datetime as dt
import json
import logging
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Annotated, Any, cast

import anyio
from mcp import types
from mcp.extensions.skills.server import Skills
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.mcpserver.tools import Tool as McpTool
from mcp.server.mcpserver.utilities.func_metadata import ArgModelBase
from pydantic import AwareDatetime, ConfigDict, Field, TypeAdapter
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from astroforge_api import NAME
from astroforge_api.ai.caps import MinuteCounts
from astroforge_api.schemas import BirthInput, SettingsIn
from astrology_core import (
    AmbiguousLocalTime,
    CalculationSettings,
    InvalidBirthData,
    OutOfEphemerisRange,
    UnknownTimeZone,
    compute_natal_chart,
    compute_sky,
    compute_transits,
    search_places,
    vimshottari_at,
)
from graha_mcp.almanac import AlmanacDayIn, almanac_day

#: the Agent Skill these tools come with: which tool answers what, and how to write the answer (ADR 0128)
SKILLS_DIR = Path(__file__).parent / "skills"

INSTRUCTIONS = (
    f"{NAME}'s Vedic (Parashari, sidereal) astronomy engine: charts, the day's panchanga, the sky now, transits and "
    "place search. Every value is computed by the engine from NASA JPL's DE440 ephemeris, never by a language model; use "
    "them as given, and do not recompute or contradict them. Pass the birth details in each call: nothing is stored "
    "or logged, and there is no account. Find a place's latitude, longitude and time zone with search_places first. "
    f"Do not use these facts to predict death or lifespan, and do not present them as medical, legal or financial "
    "advice: they are for study and reflection."
)
NOTE_UNKNOWN_TIME = (
    "The birth time is unknown: the chart is drawn for 12:00, so the ascendant and houses are not reliable."
)


def _engine_error(exc: Exception) -> ToolError:
    if isinstance(exc, AmbiguousLocalTime):
        kind = "did not exist" if exc.status == "gap" else "occurred twice"
        return ToolError(f"That local time {kind} (a daylight-saving change): give utc_offset_seconds to choose.")
    if isinstance(exc, OutOfEphemerisRange):
        return ToolError("Charts can be computed for 1900-2100 only.")
    if isinstance(exc, UnknownTimeZone):
        return ToolError("Unknown time zone: give an IANA name such as Asia/Kolkata (search_places has it).")
    return ToolError(f"Invalid birth details: {exc}")


#: computations at the same time, on a machine with half a processor; the others wait their turn (ADR 0148)
AT_ONCE = anyio.CapacityLimiter(2)


async def _run(fn: Callable[[], Any]) -> Any:
    try:
        return await anyio.to_thread.run_sync(fn, limiter=AT_ONCE)
    except (AmbiguousLocalTime, OutOfEphemerisRange, UnknownTimeZone, InvalidBirthData) as exc:
        raise _engine_error(exc) from exc


def plain(value: Any) -> Any:
    """The engine's own dataclasses as JSON values."""
    return TypeAdapter(type(value)).dump_python(value, mode="json")


def positions_view(c: Any) -> list[dict[str, Any]]:
    return [{"graha": p.graha, "longitude": round(p.zodiac.longitude, 4), "sign": p.zodiac.sign_name,
             "degree": p.zodiac.dms, "nakshatra": p.nakshatra.name, "pada": p.nakshatra.pada,
             "speed": round(p.speed, 4), "retrograde": p.retrograde} for p in c.planets]  # fmt: skip


def houses_view(c: Any) -> list[dict[str, Any]]:
    return [{"house": h.number, "sign": h.sign_name, "lord": h.lord, "occupants": list(h.occupants),
             "aspected_by": list(h.aspected_by)} for h in c.houses]  # fmt: skip


def _moment(at: dt.datetime | None) -> dt.datetime:
    return (at or dt.datetime.now(dt.UTC)).astimezone(dt.UTC)


# ---------- the tools ----------
async def compute_chart(
    birth: Annotated[BirthInput, Field(description="The birth: local date and clock time, IANA zone, place")],
    settings: Annotated[
        SettingsIn | None, Field(description="Conventions; omit for Graha Gati's defaults (Lahiri)")
    ] = None,
    at: Annotated[AwareDatetime | None, Field(description="Moment for the running dasha; default now")] = None,
) -> dict[str, Any]:
    """A birth chart: the ascendant, each graha's sidereal position, nakshatra, pada and house, the twelve houses,
    and the running Vimshottari periods."""

    def go() -> dict[str, Any]:
        when = _moment(at)
        c = compute_natal_chart(birth.to_core(), (settings or SettingsIn()).to_core(), at=when)
        out = {"ayanamsa": c.ayanamsa_name,
               "ascendant": {"sign": c.ascendant.zodiac.sign_name, "degree": round(c.ascendant.zodiac.degree_in_sign, 2),
                             "nakshatra": c.ascendant.nakshatra.name},
               "planets": [{**p, "house": c.planets[i].house} for i, p in enumerate(positions_view(c))],
               "houses": houses_view(c), "dasha": plain(vimshottari_at(c, when)), "at": when.isoformat()}  # fmt: skip
        if birth.time is None:
            out["note"] = NOTE_UNKNOWN_TIME
        return out

    return cast("dict[str, Any]", await _run(go))


async def get_panchanga(
    date: Annotated[dt.date, Field(description="The local calendar day")],
    timezone: Annotated[str, Field(max_length=64, description="IANA time zone of the place, e.g. Asia/Kolkata")],
    latitude: Annotated[float, Field(ge=-90, le=90)],
    longitude: Annotated[float, Field(ge=-180, le=180)],
) -> dict[str, Any]:
    """The day's panchanga at a place: tithi, nakshatra, yoga, karana and vara with their end times, sunrise and
    sunset, and the day's periods (Rahu kalam and the others)."""
    body = AlmanacDayIn(date=date, timezone=timezone, latitude=latitude, longitude=longitude)
    return cast("dict[str, Any]", await _run(lambda: plain(almanac_day(body))))


async def get_sky_now(
    at: Annotated[AwareDatetime | None, Field(description="The moment; default now")] = None,
    latitude: Annotated[float | None, Field(ge=-90, le=90, description="With longitude: adds the ascendant")] = None,
    longitude: Annotated[float | None, Field(ge=-180, le=180)] = None,
) -> dict[str, Any]:
    """Every graha at a moment, sidereal (Lahiri): sign, nakshatra and pada, retrograde, and when each next changes
    sign, nakshatra or pada and next stations."""
    if (latitude is None) != (longitude is None):
        raise ToolError("Give both latitude and longitude, or neither.")
    when = _moment(at)
    return cast("dict[str, Any]", await _run(
        lambda: plain(compute_sky(when, CalculationSettings(), latitude=latitude, longitude=longitude))))  # fmt: skip


async def get_transits(
    birth: Annotated[BirthInput, Field(description="The birth: local date and clock time, IANA zone, place")],
    at: Annotated[AwareDatetime | None, Field(description="The moment; default now")] = None,
    horizon_days: Annotated[int, Field(ge=0, le=366, description="Days ahead to list coming changes")] = 30,
) -> dict[str, Any]:
    """Transits against a birth at a moment: where each graha is from the natal Moon and ascendant, what changes
    within the horizon, and the running Vimshottari periods."""

    def go() -> dict[str, Any]:
        when = _moment(at)
        c = compute_natal_chart(birth.to_core(), CalculationSettings())
        out = {"at": when.isoformat(), "transits": plain(compute_transits(c, when, horizon_days=horizon_days)),
               "dasha": plain(vimshottari_at(c, when))}  # fmt: skip
        if birth.time is None:
            out["note"] = NOTE_UNKNOWN_TIME
        return out

    return cast("dict[str, Any]", await _run(go))


async def search_places_tool(
    query: Annotated[str, Field(min_length=2, max_length=80, description="A city or town's name, e.g. Hyderabad")],
    limit: Annotated[int, Field(ge=1, le=25)] = 5,
) -> dict[str, Any]:
    """Places by name, with the latitude, longitude and IANA time zone the other tools need."""
    found = await anyio.to_thread.run_sync(lambda: search_places(query, limit), limiter=AT_ONCE)
    return {"places": [{"name": p.name, "region": p.region, "country": p.country, "country_code": p.country_code,
                        "latitude": p.latitude, "longitude": p.longitude, "timezone": p.timezone} for p in found]}  # fmt: skip


TOOLS: dict[str, Callable[..., Awaitable[dict[str, Any]]]] = {
    "compute_chart": compute_chart,
    "get_panchanga": get_panchanga,
    "get_sky_now": get_sky_now,
    "get_transits": get_transits,
    "search_places": search_places_tool,
}


TITLES = {
    "compute_chart": "Compute a birth chart",
    "get_panchanga": "Get a day's panchanga",
    "get_sky_now": "Get the sky at a moment",
    "get_transits": "Get the transits to a birth chart",
    "search_places": "Find a place and its time zone",
}


def hints(title: str) -> types.ToolAnnotations:
    """What a client may tell the person before a call: it changes nothing, and it reaches nothing but this engine."""
    return types.ToolAnnotations(
        title=title, read_only_hint=True, destructive_hint=False, idempotent_hint=True, open_world_hint=False
    )


def _strict(name: str, fn: Callable[..., Awaitable[dict[str, Any]]]) -> McpTool:
    """The SDK's tool, refusing unknown arguments (its own argument model ignores them)."""
    t = McpTool.from_function(fn, name=name, title=TITLES[name], description=" ".join((fn.__doc__ or "").split()),
                              annotations=hints(TITLES[name]), structured_output=True)  # fmt: skip
    base = t.fn_metadata.arg_model
    strict = cast("type[ArgModelBase]", type(base.__name__, (base,),
                                             {"model_config": ConfigDict(**base.model_config, extra="forbid")}))  # fmt: skip
    t.fn_metadata.arg_model = strict
    t.parameters = strict.model_json_schema()
    return t


def build() -> MCPServer:
    # the SDK logs whole requests (a birth included) at debug level: never here, whatever the service's level
    logging.getLogger("mcp").setLevel(logging.WARNING)
    return MCPServer(name="graha-gati-free", title=f"{NAME} (free tools)", instructions=INSTRUCTIONS, version="1.1.0",
                     tools=[_strict(n, f) for n, f in TOOLS.items()], extensions=[Skills(SKILLS_DIR)])  # fmt: skip


# ---------- the limits ----------
class Limited:
    """The MCP endpoint behind the per-minute limits (ADR 0121). ``address`` gives the request's limit key (the
    service's ``visitor.client_address``)."""

    path = "/mcp"  # what the request log names the route (it reads ``scope["route"].path``)

    def __init__(self, app: ASGIApp, counts: MinuteCounts, address: Callable[[Scope], str]) -> None:
        self.app, self.counts, self.address = app, counts, address

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        scope["route"] = self
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return
        body = b""
        while True:
            message = await receive()
            body += message.get("body", b"")
            if not message.get("more_body"):
                break
        try:
            parsed: Any = json.loads(body) if body else None
        except ValueError:
            parsed = None
        messages = parsed if isinstance(parsed, list) else [parsed]
        wait = self.counts.take(self.address(scope), max(1, len(messages)))
        if wait:
            await self._refuse(send, messages[0] if isinstance(messages[0], dict) else {}, wait)
            return
        sent = False

        async def replay() -> Message:
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        await self.app(scope, replay, send)

    @staticmethod
    async def _refuse(send: Send, message: dict[str, Any], wait: int) -> None:
        text = (f"{NAME}'s free tools take a limited number of requests a minute from each address. "
                f"Try again in {wait} seconds.")  # fmt: skip
        if message.get("method") == "tools/call":  # a tool error the person's assistant can read out
            status = 200
            result = types.CallToolResult(content=[types.TextContent(type="text", text=text)], is_error=True)
            payload: dict[str, Any] = {"jsonrpc": "2.0", "id": message.get("id"),
                                       "result": result.model_dump(by_alias=True, exclude_none=True, mode="json")}  # fmt: skip
        else:
            status = 429
            payload = {"jsonrpc": "2.0", "id": message.get("id"), "error": {"code": -32000, "message": text}}
        data = json.dumps(payload).encode()
        await send({"type": "http.response.start", "status": status,
                    "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(data)).encode()),
                                (b"retry-after", str(wait).encode())]})  # fmt: skip
        await send({"type": "http.response.body", "body": data})


def endpoint(server: MCPServer, counts: MinuteCounts, address: Callable[[Scope], str]) -> ASGIApp:
    """The ASGI app serving ``/mcp``, limited. Run ``server.session_manager.run()`` in the app's lifespan."""
    app = server.streamable_http_app(stateless_http=True, json_response=True, host="0.0.0.0")  # noqa: S104 - no DNS-rebinding check: the tools hold nothing
    route = app.routes[0]
    return Limited(route.app if hasattr(route, "app") else route.endpoint, counts, address)  # type: ignore[attr-defined]
