"""RFC 9457 problem details for every error.

A problem has a stable ``type`` URI under ``https://astroforge.dev/problems/``, a ``title``, the HTTP
``status``, a human ``detail`` and the request path as ``instance``. Extension members carry what a client
needs to act: ``errors`` for validation failures and ``alternatives`` for an ambiguous local time.
Unexpected exceptions become a generic 500 that never includes exception text.
"""

from __future__ import annotations

import datetime as dt
import logging
from http import HTTPStatus
from typing import Any, cast

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from astrology_core import AmbiguousLocalTime, InvalidBirthData, OutOfEphemerisRange, UnknownTimeZone

PROBLEM_BASE = "https://astroforge.dev/problems/"
PROBLEM_JSON = "application/problem+json"

log = logging.getLogger("astroforge.errors")


class ProblemError(Exception):
    """An error with a problem type. Raise it anywhere in a request; the handler renders it."""

    def __init__(
        self,
        status: int,
        slug: str,
        title: str,
        detail: str | None = None,
        *,
        headers: dict[str, str] | None = None,
        **extensions: Any,
    ) -> None:
        super().__init__(detail or title)
        self.status = status
        self.slug = slug
        self.title = title
        self.detail = detail
        self.headers = headers
        self.extensions = extensions


def problem_response(
    request: Request,
    status: int,
    slug: str,
    title: str,
    detail: str | None = None,
    headers: dict[str, str] | None = None,
    **extensions: Any,
) -> JSONResponse:
    body: dict[str, Any] = {"type": PROBLEM_BASE + slug, "title": title, "status": status}
    if detail:
        body["detail"] = detail
    body["instance"] = request.url.path
    body.update(extensions)
    return JSONResponse(body, status_code=status, media_type=PROBLEM_JSON, headers=headers)


_SLUG_BY_STATUS = {
    400: "bad-request",
    401: "unauthorized",
    403: "forbidden",
    404: "not-found",
    405: "method-not-allowed",
    409: "conflict",
    413: "payload-too-large",
    415: "unsupported-media-type",
    422: "unprocessable",
    429: "too-many-requests",
    503: "service-unavailable",
}


def _status_title(status: int) -> str:
    try:
        return HTTPStatus(status).phrase
    except ValueError:
        return "Error"


async def _problem(request: Request, exc: Exception) -> JSONResponse:
    e = cast(ProblemError, exc)
    return problem_response(request, e.status, e.slug, e.title, e.detail, e.headers, **e.extensions)


async def _http(request: Request, exc: Exception) -> JSONResponse:
    e = cast(StarletteHTTPException, exc)
    status = e.status_code
    detail = e.detail if isinstance(e.detail, str) and e.detail != _status_title(status) else None
    if status == 404 and detail == "Not Found":
        detail = None
    return problem_response(
        request,
        status,
        _SLUG_BY_STATUS.get(status, "http-error"),
        _status_title(status),
        detail,
        dict(e.headers) if e.headers else None,
    )


async def _validation(request: Request, exc: Exception) -> JSONResponse:
    e = cast(RequestValidationError, exc)
    # The submitted values are left out on purpose: they can be birth data.
    errors = [
        {"loc": [str(p) for p in err.get("loc", ())], "msg": err.get("msg", ""), "type": err.get("type", "")}
        for err in e.errors()
    ]
    return problem_response(
        request,
        422,
        "validation-error",
        "Invalid request",
        "One or more fields are invalid.",
        errors=errors,
    )


async def _ambiguous(request: Request, exc: Exception) -> JSONResponse:
    e = cast(AmbiguousLocalTime, exc)
    epoch = dt.datetime(1970, 1, 1, tzinfo=dt.UTC)
    alternatives = [
        {"utc": (epoch + dt.timedelta(milliseconds=ms)).isoformat().replace("+00:00", "Z"), "utc_offset_seconds": off}
        for ms, off in e.alternatives
    ]
    kind = "did not exist" if e.status == "gap" else "occurred twice"
    return problem_response(
        request,
        422,
        "ambiguous-local-time",
        "Ambiguous local time",
        f"This birth time {kind} on the local clocks because of a daylight-saving change. "
        "Choose one of the alternatives and send its utc_offset_seconds.",
        time_status=e.status,
        alternatives=alternatives,
    )


async def _out_of_range(request: Request, exc: Exception) -> JSONResponse:
    return problem_response(
        request,
        422,
        "out-of-ephemeris-range",
        "Date outside the ephemeris",
        "Charts can be computed for 1900-2100 only.",
    )


async def _unknown_zone(request: Request, exc: Exception) -> JSONResponse:
    e = cast(UnknownTimeZone, exc)
    return problem_response(request, 422, "unknown-time-zone", "Unknown time zone", str(e))


async def _invalid_birth(request: Request, exc: Exception) -> JSONResponse:
    return problem_response(request, 422, "invalid-birth-data", "Invalid birth data", str(exc))


async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
    # The traceback goes to the server log; the client gets nothing internal, only the id to quote.
    request_id = _request_id(request)
    log.error(
        "unhandled error on %s %s request_id=%s", request.method, _route_template(request), request_id, exc_info=exc
    )
    # this handler runs outside the request middleware, so the id header is added here
    return problem_response(
        request,
        500,
        "internal-error",
        "Internal Server Error",
        "Something went wrong on our side.",
        {"X-Request-ID": request_id},
        request_id=request_id,
    )


def _request_id(request: Request) -> str:
    return str(request.scope.get("state", {}).get("request_id", "unknown"))


def _route_template(request: Request) -> str:
    route = request.scope.get("route")
    return getattr(route, "path", "<unmatched>")


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ProblemError, _problem)
    app.add_exception_handler(StarletteHTTPException, _http)
    app.add_exception_handler(RequestValidationError, _validation)
    app.add_exception_handler(AmbiguousLocalTime, _ambiguous)
    app.add_exception_handler(OutOfEphemerisRange, _out_of_range)
    app.add_exception_handler(UnknownTimeZone, _unknown_zone)
    app.add_exception_handler(InvalidBirthData, _invalid_birth)
    app.add_exception_handler(Exception, _unhandled)
