"""Every error is RFC 9457 problem details, and none leaks input or internals. Every request has one line in the log, without its content."""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from astroforge_api.config import Settings
from astroforge_api.logging import JsonFormatter, uuid7_hex
from astroforge_api.public_app import create_app

ASK = "/api/v1/ai/ask-public"
CHART = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()


def _app() -> Any:
    return create_app(Settings(llm_provider="fake"))


def is_problem(r: Any, status: int, slug: str) -> bool:
    body = r.json()
    return bool(r.status_code == status and body["type"].endswith(f"/{slug}") and body["status"] == status
                and r.headers["content-type"].startswith("application/problem+json"))  # fmt: skip


def test_an_unknown_address_and_a_wrong_method_are_problems():
    c = TestClient(_app())
    r = c.get("/api/v1/no-such-thing")
    assert is_problem(r, 404, "not-found") and r.json()["instance"] == "/api/v1/no-such-thing"
    assert is_problem(c.delete(ASK), 405, "method-not-allowed")


def test_validation_errors_list_fields_without_echoing_values():
    r = TestClient(_app()).post(ASK, json={"question": "my secret " * 200, "chart": "x", "surprise": 1})
    assert is_problem(r, 422, "validation-error")
    assert {tuple(e["loc"]) for e in r.json()["errors"]} == {
        ("body", "question"),
        ("body", "chart"),
        ("body", "surprise"),
    }
    assert "my secret" not in r.text


def test_an_unexpected_error_is_a_bare_500(caplog):
    app = _app()

    @app.get("/api/v1/boom")
    def boom() -> None:
        raise RuntimeError("secret internal detail")

    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/api/v1/boom")
        quoted = c.get("/api/v1/boom", headers={"x-request-id": "support-ticket-1234"})
    assert is_problem(r, 500, "internal-error")
    assert "secret internal detail" not in r.text and "Traceback" not in r.text
    assert "unhandled error on GET /api/v1/boom" in caplog.text  # the server's log keeps the cause
    # the id somebody can quote is in the body, in the header and in the log line with the traceback
    assert r.headers["x-request-id"] == r.json()["request_id"] and f"request_id={r.json()['request_id']}" in caplog.text
    assert quoted.json()["request_id"] == quoted.headers["x-request-id"] == "support-ticket-1234"


def test_a_request_is_one_line_of_json_without_what_was_asked(caplog):
    caplog.set_level(logging.DEBUG)
    r = TestClient(_app()).post(f"{ASK}?who=Kamala", json={"question": "Will Kamala find work in Pune?", "chart": CHART},
                                headers={"x-request-id": "support-0001"})  # fmt: skip
    assert r.status_code == 200 and r.headers["x-request-id"] == "support-0001"
    lines = [json.loads(JsonFormatter().format(x)) for x in caplog.records if x.name.startswith("astroforge")]
    text = json.dumps(lines)
    assert lines and not [private for private in ("Kamala", "Pune", "Sagittarius", "testclient") if private in text]
    [access] = [line for line in lines if line["logger"] == "astroforge.access"]
    assert {"ts", "level", "logger", "msg", "method", "status", "duration_ms"} <= set(access)
    assert (
        access["route"] == ASK and access["request_id"] == "support-0001"
    )  # the address, without what stands behind the "?"


def test_generated_request_ids_are_time_ordered():
    a, b = uuid7_hex(), uuid7_hex()
    assert re.fullmatch(r"[0-9a-f]{12}7[0-9a-f]{3}[89ab][0-9a-f]{15}", a)
    assert a[:12] <= b[:12]
