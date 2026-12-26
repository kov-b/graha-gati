"""Fixtures for the astrology-core suites."""

from __future__ import annotations

from typing import Any

import pytest
from golden_util import golden


@pytest.fixture(scope="session")
def charts() -> list[dict[str, Any]]:
    return golden("charts.json")["cases"]
