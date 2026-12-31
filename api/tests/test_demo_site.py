"""One service has the pages, Ask, the MCP tools and their Skill, and keeps nothing."""

from __future__ import annotations

import gzip
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from astroforge_api import __version__
from astroforge_api.config import Settings
from astroforge_api.public_app import create_app

CHART = (Path(__file__).parent / "fixtures" / "ask_context_positions.txt").read_text()


@pytest.fixture
def site(tmp_path):
    (tmp_path / "about").mkdir()
    (tmp_path / "index.html").write_text("<title>Classic</title>")
    (tmp_path / "about" / "index.html").write_text("<title>About</title>")
    (tmp_path / "app.js").write_text("const x = 1;")
    (tmp_path / "app.js.gz").write_bytes(gzip.compress(b"const x = 1;"))
    settings = Settings(llm_provider="fake", ask_tools=True, demo_site=str(tmp_path))
    with TestClient(create_app(settings)) as client:
        yield client


def test_the_pages_and_the_service_share_one_address(site):
    assert "Classic" in site.get("/").text and "About" in site.get("/about/").text
    assert site.get("/api/v1/health/ready").json()["status"] == "ok"
    asked = site.post("/api/v1/ai/ask-public", json={"question": "What about work?", "chart": CHART, "history": []})
    assert asked.status_code == 200 and asked.json()["steps"] == []
    assert site.get("/no-such-page").status_code == 404


def test_a_mistyped_address_gets_a_page_with_the_way_back(site, tmp_path):
    (tmp_path / "missing.html").write_text('<a href="/">Graha Gati</a>')
    person = site.get("/abuot", headers={"accept": "text/html,application/xhtml+xml"})
    assert person.status_code == 404 and 'href="/"' in person.text
    assert person.headers["content-type"].startswith("text/html") and "content-security-policy" in person.headers
    program = site.get("/api/v1/nothing", headers={"accept": "application/json"})
    assert program.status_code == 404 and program.json()["title"] == "Not Found"


def test_the_pages_say_they_reach_no_other_site_and_are_not_for_search(site):
    h = site.get("/").headers
    assert "connect-src 'self'" in h["content-security-policy"] and "script-src 'self';" in h["content-security-policy"]
    assert h["x-robots-tag"] == "noindex" and h["x-content-type-options"] == "nosniff"
    assert "set-cookie" not in h


def test_a_script_comes_compressed_and_with_its_own_type(site):
    r = site.get("/app.js", headers={"accept-encoding": "gzip"})
    assert r.headers["content-encoding"] == "gzip" and r.text == "const x = 1;"
    assert r.headers["content-type"].startswith("text/javascript")
    plain = site.get("/app.js", headers={"accept-encoding": "identity"})
    assert "content-encoding" not in plain.headers and plain.text == "const x = 1;"
    again = site.get("/app.js", headers={"accept-encoding": "gzip", "if-none-match": r.headers["etag"]})
    assert again.status_code == 304


def test_the_page_hears_what_happens_while_it_waits(site):
    """The same address answers as a stream when the page asks for one (ADR 0130)."""
    ask = {"question": "What about work?", "chart": CHART, "history": []}
    r = site.post("/api/v1/ai/ask-public", json=ask, headers={"accept": "text/event-stream"})
    assert r.headers["content-type"].startswith("text/event-stream") and r.headers["cache-control"] == "no-store"
    events = [dict(line.split(": ", 1) for line in e.split("\n")) for e in r.text.strip().split("\n\n")]
    assert [e["event"] for e in events] == ["checking", "answer"]
    assert json.loads(events[-1]["data"]).keys() == site.post("/api/v1/ai/ask-public", json=ask).json().keys()
    # a chart it does not accept is refused with a status, not in the stream
    bad = site.post("/api/v1/ai/ask-public", json=ask | {"chart": "x" * 60}, headers={"accept": "text/event-stream"})
    assert bad.status_code == 422


def test_a_failure_in_the_stream_is_told_without_its_text(site, monkeypatch, caplog):
    def broken(*a, **k):
        raise RuntimeError("What about work?")

    monkeypatch.setattr(site.app.state.public_ask, "ask", broken)
    ask = {"question": "What about work?", "chart": CHART, "history": []}
    r = site.post("/api/v1/ai/ask-public", json=ask, headers={"accept": "text/event-stream"})
    assert r.text == "event: failed\ndata: {}\n\n" and "What about work?" not in caplog.text


def test_the_container_prices_an_answer_with_the_checked_price_list():
    import re

    import yaml

    root = Path(__file__).parents[2]
    image = (root / "Dockerfile").read_text()
    model = re.search(r"ASTROFORGE_LLM_MODEL=(\S+)", image)[1]
    price = yaml.safe_load((root / "evals" / "data" / "prices.yaml").read_text())[model]
    assert float(re.search(r"PRICE_INPUT_PER_MTOK=(\S+)", image)[1]) == price["input"]
    assert float(re.search(r"PRICE_OUTPUT_PER_MTOK=(\S+)", image)[1]) == price["output"]


def test_the_free_tools_come_with_a_skill_that_explains_each():
    """The Skill is listed and read through the SDK's own client, which checks the file against its digest."""
    import httpx2
    from mcp.client.client import Client
    from mcp.client.streamable_http import streamable_http_client
    from mcp.extensions.skills.client import SkillsClientExtension
    from test_mcp_public import TOOLS, _app, _with

    app = _app()

    async def go():
        http = httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url="http://free.test")
        async with http, Client(streamable_http_client("http://free.test/mcp", http_client=http),
                                extensions=(SkillsClientExtension(),)) as c:  # fmt: skip
            skills = c.extension(SkillsClientExtension)
            [skill] = (await skills.list_skills()).skills
            return skill, (await skills.read_file(skill)).text

    skill, text = _with(app, go)
    assert skill.name == "vedic-chart-reading" and "never from your own calculation" in skill.description
    assert all(f"`{name}`" in text for name in TOOLS)
    assert json.dumps(text)  # plain text, readable by any client


@pytest.mark.parametrize(
    ("commit", "version"),
    [
        ("212ab43c9f0b1d2e3f4a5b6c7d8e9f0a1b2c3d4e", f"{__version__}+212ab43"),
        ("", __version__),
        ("not a commit", __version__),
    ],
)
def test_the_health_check_says_which_version_runs(monkeypatch, commit, version):
    """It always said 1.0.0, so nobody could tell whether a change was online. Render gives each deploy the commit it was built from."""
    monkeypatch.setenv("RENDER_GIT_COMMIT", commit)
    with TestClient(create_app(Settings())) as client:
        for check in ("live", "ready"):
            assert client.get(f"/api/v1/health/{check}").json() == {"status": "ok", "version": version}
