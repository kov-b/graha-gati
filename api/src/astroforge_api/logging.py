"""Structured request logging that cannot leak a birth, a question or an address.

Every log line is one JSON object on stdout: ``ts``, ``level``, ``logger``, ``msg``, the ``request_id`` of the
request it belongs to (through a context variable, so log lines written deep inside a request carry it too),
and for the access line ``method``, ``route`` (the *template*, never the concrete path or query string), ``status`` and
``duration_ms``. Bodies, query strings, headers and addresses are never logged. Run uvicorn with ``--no-access-log``: its
own access log prints full paths with query strings.

``ASTROFORGE_LOG_FORMAT=text`` switches to plain lines for reading in a terminal.
"""

from __future__ import annotations

import contextvars
import datetime as dt
import json
import logging
import os
import re
import sys
import time

from starlette.types import ASGIApp, Message, Receive, Scope, Send

access_log = logging.getLogger("astroforge.access")
request_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar("request_id", default=None)

_SAFE_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{8,64}$")
#: fields a log call may add with ``extra=``; anything else is ignored, so nothing slips in by accident
FIELDS = (
    "method",
    "route",
    "status",
    "duration_ms",
    "attempts",
    "error_type",
    # how an answer went. Words of a fixed list and numbers: never a question, an answer or a chart
    "outcome",
    "limited",
    "provider",
    "model",
    "ms",
    "tried",
    "why",
    "stands",
)


def uuid7_hex() -> str:
    """A UUIDv7 (RFC 9562) as 32 hex digits: time-ordered, so ids sort by when the request arrived."""
    ms = time.time_ns() // 1_000_000
    rand = int.from_bytes(os.urandom(10), "big")
    value = (
        (ms & ((1 << 48) - 1)) << 80 | 0x7 << 76 | (rand >> 68 & 0xFFF) << 64 | 0b10 << 62 | (rand & ((1 << 62) - 1))
    )
    return f"{value:032x}"


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry: dict[str, object] = {
            "ts": dt.datetime.fromtimestamp(record.created, dt.UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
        }
        rid = getattr(record, "request_id", None) or request_id_var.get()
        if rid:
            entry["request_id"] = rid
        for field in FIELDS:
            if hasattr(record, field):
                entry[field] = getattr(record, field)
        if record.exc_info:
            entry["exc"] = self.formatException(record.exc_info)
        return json.dumps(entry, ensure_ascii=False, default=str)


def configure_logging(level: str = "INFO", fmt: str = "json", logger: str = "astroforge") -> None:
    """One handler (JSON lines or plain text, on stdout) for ``logger`` and everything below it."""
    root = logging.getLogger(logger)
    root.setLevel(level.upper())
    formatter: logging.Formatter = (
        JsonFormatter() if fmt == "json" else logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s")
    )
    for h in root.handlers:
        if getattr(h, "_astroforge", False):
            h.setFormatter(formatter)
            return
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)
    handler._astroforge = True  # type: ignore[attr-defined]
    root.addHandler(handler)


class RequestLogMiddleware:
    """Pure ASGI middleware (no body buffering) that tags, correlates and logs each HTTP request."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming = dict(scope.get("headers") or []).get(b"x-request-id", b"").decode("latin-1")
        request_id = incoming if _SAFE_REQUEST_ID.match(incoming) else uuid7_hex()
        # request.state.request_id for handlers, including the 500 handler, which runs outside this middleware
        state = scope.setdefault("state", {})
        state["request_id"] = request_id
        token = request_id_var.set(request_id)
        status = 500
        start = time.perf_counter()

        async def send_wrapper(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = list(message.get("headers", []))
                headers.append((b"x-request-id", request_id.encode("latin-1")))
                message["headers"] = headers
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            route = scope.get("route")
            template = getattr(route, "path", None) or "<unmatched>"
            duration = round((time.perf_counter() - start) * 1000, 1)
            extra: dict[str, object] = {
                "method": scope.get("method", "?"),
                "route": template,
                "status": status,
                "duration_ms": duration,
                "request_id": request_id,
            }
            access_log.info(
                "request method=%s route=%s status=%d duration_ms=%.1f request_id=%s",
                extra["method"],
                template,
                status,
                duration,
                request_id,
                extra=extra,
            )
            request_id_var.reset(token)
