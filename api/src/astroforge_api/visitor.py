"""The address that the limits are counted against. It is never stored or logged: ``ai.caps`` keeps a keyed hash of it."""

from __future__ import annotations

import ipaddress

from starlette.requests import Request

from astroforge_api.config import Settings


def client_address(request: Request) -> str:
    """Behind a load balancer, which appends to what the client sent, it is the last entry of ``client_ip_header``: the one the
    load balancer itself added, never one the client could write. Without that header it is the connection's address."""
    settings: Settings = request.app.state.settings
    if settings.client_ip_header:
        entries = [e.strip() for e in request.headers.get(settings.client_ip_header, "").split(",") if e.strip()]
        if len(entries) > settings.client_ip_hops:
            return limit_key(entries[-1 - settings.client_ip_hops])
    return limit_key(request.client.host) if request.client else "unknown"


def limit_key(address: str) -> str:
    """The unit a limit counts: an IPv4 address as it is, an IPv6 address by its /64 network. One home or phone line is
    given a whole /64, so counting single IPv6 addresses would let one visitor take a new allowance for each of 2^64
    addresses. Anything that is not an address is kept as it is."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped:
            return str(ip.ipv4_mapped)
        return str(ipaddress.IPv6Network((ip, 64), strict=False))
    return str(ip)
