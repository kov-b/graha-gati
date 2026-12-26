"""The pages, served by the service itself so that one small machine is the whole site (ADR 0128). The folder is what
``npm run build`` in web/ writes; the pages keep nothing and ask nothing of any other site, and
their headers say so. A text file is sent from its gzip copy when the browser takes one, so none is compressed twice.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Any

from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

HEADERS = {
    "content-security-policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        "font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; "
        "form-action 'self'"
    ),
    # the page's "Use my location"; it stays in the browser
    "permissions-policy": "geolocation=(self), camera=(), microphone=()",
    "cross-origin-opener-policy": "same-origin",
    "strict-transport-security": "max-age=31536000",
    "x-robots-tag": "noindex",  # not for search engines
    "cache-control": "no-cache",  # kept by the browser, asked for again each time (304 when unchanged)
}


class DemoPages(StaticFiles):
    def __init__(self, folder: str) -> None:
        super().__init__(directory=folder, html=True)

    async def get_response(self, path: str, scope: Scope) -> Response:
        """A person who mistyped the address gets a page with the way back; a program gets the problem as before."""
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            accepts = next((v for k, v in scope["headers"] if k == b"accept"), b"")
            missing = Path(str(self.directory)) / "missing.html"
            if exc.status_code != 404 or b"text/html" not in accepts or not missing.exists():
                raise
            return self.file_response(missing, missing.stat(), scope, 404)

    def file_response(
        self, full_path: Any, stat_result: os.stat_result, scope: Scope, status_code: int = 200
    ) -> Response:
        path, zipped = Path(full_path), Path(f"{full_path}.gz")
        accepts = next((v for k, v in scope["headers"] if k == b"accept-encoding"), b"")
        encoded = b"gzip" in accepts and zipped.exists()
        if encoded:
            response = super().file_response(zipped, zipped.stat(), scope, status_code)
        else:
            response = super().file_response(full_path, stat_result, scope, status_code)
        if response.status_code != 304:
            kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
            text = kind.startswith("text/") or kind == "application/javascript"
            response.headers["content-type"] = f"{kind}; charset=utf-8" if text else kind
            if encoded:
                response.headers["content-encoding"] = "gzip"
        response.headers["vary"] = "accept-encoding"
        for name, value in HEADERS.items():
            response.headers[name] = value
        return response
