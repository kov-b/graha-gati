"""Access to the JSON data bundled with the package."""

from __future__ import annotations

import json
from importlib import resources
from typing import Any


def load_json(name: str) -> Any:
    """The ``data`` member of a bundled JSON file (each file also carries a ``_provenance`` member)."""
    with resources.files("astrology_core.data").joinpath(name).open("r", encoding="utf-8") as f:
        return json.load(f)["data"]
