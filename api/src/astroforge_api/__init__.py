"""Graha Gati's service: the pages, Ask, the year ahead and the MCP tools, in one process."""

import os

# ONNX Runtime, which runs the small search model, reports its use to its maker unless told not to. The privacy page
# says who learns something about a visit, and that company isn't one of them.
os.environ.setdefault("ORT_DISABLE_TELEMETRY", "1")

__version__ = "1.0.0"

#: the product's name, as people see it in answers and pages
NAME = "Graha Gati"

#: every route of the service lives under this prefix
API_PREFIX = "/api/v1"
