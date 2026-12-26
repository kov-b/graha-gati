"""The MCP tools, through the official SDK's own client over Streamable HTTP, served by the whole service in process: no key, the engine's
answers, nothing stored or logged, and the limits per address and for all."""

from __future__ import annotations

import ast
import json
import logging
from pathlib import Path
from typing import Any

import anyio
import httpx2
import pytest
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

from astroforge_api.config import Settings
from astroforge_api.public_app import create_app
from astroforge_api.schemas import BirthInput
from astrology_core import CalculationSettings, compute_natal_chart
from graha_mcp import public as mcp_public

URL = "http://free.test"
BIRTH = json.loads((Path(__file__).parent / "fixtures" / "birth.json").read_text())["birth"]
AT = "2026-10-12T12:00:00Z"
TOOLS = {"compute_chart", "get_panchanga", "get_sky_now", "get_transits", "search_places"}


def _app(**kw: Any) -> Any:
    return create_app(Settings(llm_provider="fake", client_ip_header="x-forwarded-for", **kw))


def _with(app: Any, go: Any) -> Any:
    """``go()`` inside one run of the app's lifespan, as in production (the SDK's session manager runs once)."""

    async def main() -> Any:
        async with app.router.lifespan_context(app):
            return await go()

    return anyio.run(main)


async def _sdk(app: Any, calls: Any, ip: str = "203.0.113.9") -> Any:
    http = httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url=URL, headers={"x-forwarded-for": ip})
    async with http, Client(streamable_http_client(f"{URL}/mcp", http_client=http)) as c:  # type: ignore[arg-type]
        return await calls(c)


async def _post(app: Any, body: dict[str, Any], ip: str = "203.0.113.9") -> Any:
    async with httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url=URL) as http:
        return await http.post("/mcp", json=body, headers={"x-forwarded-for": ip,
                                                           "accept": "application/json, text/event-stream"})  # fmt: skip


def _session(app: Any, calls: Any, ip: str = "203.0.113.9") -> Any:
    return _with(app, lambda: _sdk(app, calls, ip))


def _raw(app: Any, body: dict[str, Any], ip: str = "203.0.113.9") -> Any:
    return _with(app, lambda: _post(app, body, ip))


def test_the_five_tools_are_listed_with_strict_schemas_and_no_key():
    listed = _session(_app(), lambda c: c.list_tools())
    by = {t.name: t for t in listed.tools}
    assert set(by) == TOOLS
    assert all(t.input_schema["additionalProperties"] is False for t in listed.tools)
    assert "birth" in by["compute_chart"].input_schema["required"]
    # what a client may tell the person: a title, and that nothing is changed and nothing else is reached
    assert all(t.title and t.annotations.title == t.title for t in listed.tools)
    assert {(t.annotations.read_only_hint, t.annotations.destructive_hint, t.annotations.open_world_hint)
            for t in listed.tools} == {(True, False, False)}  # fmt: skip


def test_a_chart_is_the_engines_own_and_the_same_twice():
    async def calls(c: Any) -> Any:
        return [await c.call_tool("compute_chart", {"birth": BIRTH, "at": AT}) for _ in range(2)]

    a, b = _session(_app(), calls)
    assert not a.is_error and a.structured_content == b.structured_content
    got = a.structured_content
    engine = compute_natal_chart(BirthInput(**BIRTH).to_core(), CalculationSettings())
    assert [(p["graha"], p["longitude"], p["house"]) for p in got["planets"]] == [
        (p.graha, round(p.zodiac.longitude, 4), p.house) for p in engine.planets
    ]
    assert got["ascendant"]["sign"] == engine.ascendant.zodiac.sign_name and len(got["houses"]) == 12
    assert got["dasha"] and "note" not in got


def test_the_other_tools_answer_from_the_engine():
    async def calls(c: Any) -> Any:
        places = await c.call_tool("search_places", {"query": "Hyderabad", "limit": 3})
        day = await c.call_tool("get_panchanga", {"date": "2026-11-24", "timezone": "Asia/Kolkata",
                                                  "latitude": 17.385, "longitude": 78.4867})  # fmt: skip
        sky = await c.call_tool("get_sky_now", {"at": AT})
        transits = await c.call_tool("get_transits", {"birth": {**BIRTH, "time": None}, "at": AT, "horizon_days": 7})
        return places, day, sky, transits

    places, day, sky, transits = _session(_app(), calls)
    first = places.structured_content["places"][0]
    assert first["name"] == "Hyderabad" and first["timezone"] == "Asia/Kolkata"
    assert not day.is_error and day.structured_content["date"] == "2026-11-24"
    assert not sky.is_error and sky.structured_content
    assert not transits.is_error and transits.structured_content["dasha"]
    assert "unknown" in transits.structured_content["note"]  # no time: the houses are flagged


def test_bad_input_is_a_clear_tool_error_never_a_guess():
    async def calls(c: Any) -> Any:
        extra = await c.call_tool("compute_chart", {"birth": BIRTH, "longitude_of_moon": 12.5})
        old = await c.call_tool("compute_chart", {"birth": {**BIRTH, "date": "1850-01-01"}})
        zone = await c.call_tool("get_panchanga", {"date": "2026-11-24", "timezone": "Mars/Olympus",
                                                   "latitude": 17.4, "longitude": 78.5})  # fmt: skip
        half = await c.call_tool("get_sky_now", {"latitude": 17.4})
        return extra, old, zone, half

    for r in _session(_app(), calls):
        assert r.is_error and r.content[0].text


def test_past_the_minute_limit_a_tool_says_when_to_try_again_and_others_are_unaffected():
    app = _app(public_mcp_per_minute=4)

    async def calls(c: Any) -> Any:  # the client's initialize and its tool listing count too
        return [await c.call_tool("search_places", {"query": "Pune"}) for _ in range(3)]

    async def both() -> Any:
        mine = await _sdk(app, calls)
        other = await _sdk(app, lambda c: c.call_tool("search_places", {"query": "Pune"}), ip="198.51.100.4")
        return mine, other

    results, other = _with(app, both)
    assert not results[0].is_error and results[-1].is_error
    assert "Try again in" in results[-1].content[0].text
    assert not other.is_error


def test_the_limit_counts_an_ipv6_network_and_ignores_forged_entries():
    app = _app(public_mcp_per_minute=2)
    body = {"jsonrpc": "2.0", "id": 7, "method": "ping"}

    async def go() -> Any:
        return [await _post(app, body, ip) for ip in ("2001:db8:5:5::1", "6.6.6.6, 2001:db8:5:5::2",
                                                       "2001:db8:5:5:ffff::3")]  # the same /64 each time  # fmt: skip

    first, forged, refused = _with(app, go)
    assert first.status_code != 429 and forged.status_code != 429
    assert refused.status_code == 429 and int(refused.headers["retry-after"]) >= 1
    assert refused.json()["id"] == 7 and "Try again" in refused.json()["error"]["message"]


def test_the_instance_has_a_ceiling_for_everyone():
    app = _app(public_mcp_site_per_minute=2)
    body = {"jsonrpc": "2.0", "id": 1, "method": "ping"}

    async def go() -> Any:
        return [(await _post(app, body, f"198.51.100.{i}")).status_code for i in range(3)]

    codes = _with(app, go)
    assert 429 not in codes[:2] and codes[2] == 429


def test_nothing_from_a_call_reaches_a_log(caplog: Any):
    canary = {**BIRTH, "place_name": "canary-9f3e village", "label": "canary-person"}
    with caplog.at_level(logging.DEBUG):
        r = _session(_app(), lambda c: c.call_tool("compute_chart", {"birth": canary, "at": AT}))
    assert not r.is_error
    logged = " ".join(f"{x.getMessage()} {vars(x)}" for x in caplog.records)
    assert caplog.records and "canary" not in logged and "1990-08-15" not in logged and "78.4867" not in logged
    assert "/mcp" in logged  # the route, and nothing else


def test_switched_off_there_is_no_mcp_endpoint():
    assert _raw(_app(public_mcp=False), {"jsonrpc": "2.0", "id": 1, "method": "ping"}).status_code == 404


def test_no_tool_is_backed_by_a_language_model_or_reaches_another_site():
    tree = ast.parse(Path(mcp_public.__file__).read_text())
    imported = {n.module or "" for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)}
    imported |= {a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
    forbidden = ("astroforge_api.ai.gateway", "astroforge_api.ai.provider", "anthropic", "urllib", "httpx")
    assert not {m for m in imported if m.startswith(forbidden)}


@pytest.mark.parametrize("name", sorted(TOOLS))
def test_every_tool_says_what_it_does(name: str):
    assert len((mcp_public.TOOLS[name].__doc__ or "").strip()) > 40
