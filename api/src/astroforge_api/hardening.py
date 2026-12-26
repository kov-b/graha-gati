"""Response headers every answer carries, and a cap on request bodies.

The API serves JSON, so its default Content-Security-Policy allows nothing at all (the pages bring their own,
``demo_pages.py``). Responses speak of a person's chart, so no cache may keep them. A request body larger than any route
accepts is refused before it is read.
"""

from __future__ import annotations

from starlette.types import ASGIApp, Message, Receive, Scope, Send

#: the largest body a route accepts is a question with ten earlier turns; 256 KiB leaves room for JSON escaping
MAX_BODY_BYTES = 256 * 1024

DEFAULT_HEADERS: tuple[tuple[bytes, bytes], ...] = (
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"),
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cross-origin-resource-policy", b"same-origin"),
    (b"cache-control", b"no-store"),
)
#: the interactive documentation loads its viewer from a CDN; it gets no CSP (and is off in production)
DOCS_PATHS = ("/api/v1/docs",)


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp, max_body_bytes: int = MAX_BODY_BYTES) -> None:
        self.app = app
        self.max_body = max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        is_docs = scope["path"].startswith(DOCS_PATHS)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                present = {k.lower() for k, _ in message.get("headers", [])}
                extra = [
                    (k, v)
                    for k, v in DEFAULT_HEADERS
                    if k not in present and not (is_docs and k == b"content-security-policy")
                ]
                message["headers"] = [*message.get("headers", []), *extra]
            await send(message)

        declared = dict(scope.get("headers", [])).get(b"content-length")
        if declared is not None and declared.isdigit() and int(declared) > self.max_body:
            await self._refuse(send_with_headers)
            return

        if declared is None and scope["method"] in {"POST", "PUT", "PATCH", "DELETE"}:
            # no declared length (chunked): read the body here, at most max_body bytes, then replay it
            chunks: list[bytes] = []
            size = 0
            while True:
                message = await receive()
                if message["type"] != "http.request":
                    break
                chunks.append(message.get("body", b""))
                size += len(chunks[-1])
                if size > self.max_body:
                    await self._refuse(send_with_headers)
                    return
                if not message.get("more_body", False):
                    break
            replayed = False

            async def replay() -> Message:
                nonlocal replayed
                if replayed:
                    return await receive()
                replayed = True
                return {"type": "http.request", "body": b"".join(chunks), "more_body": False}

            await self.app(scope, replay, send_with_headers)
            return

        await self.app(scope, receive, send_with_headers)

    @staticmethod
    async def _refuse(send: Send) -> None:
        body = (
            b'{"type":"https://astroforge.dev/problems/payload-too-large","title":"Payload too large",'
            b'"status":413,"detail":"The request body is larger than any route accepts."}'
        )
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/problem+json"),
                    (b"content-length", str(len(body)).encode()),
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})
