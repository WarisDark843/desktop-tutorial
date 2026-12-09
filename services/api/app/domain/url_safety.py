"""SSRF-safe URL validation for URL scan and Buy Now redirects (spec §6, §14, §18)."""
from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlsplit

MAX_URL_LENGTH = 2048
BLOCKED_HOSTNAMES = {"localhost", "localhost.localdomain", "metadata.google.internal", "metadata"}


class UnsafeUrl(ValueError):
    pass


@dataclass(frozen=True)
class SafeUrl:
    url: str
    host: str
    resolved_ips: tuple[str, ...]


def _ip_is_blocked(ip: ipaddress._BaseAddress) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved
            or ip.is_unspecified or (isinstance(ip, ipaddress.IPv4Address) and ip in ipaddress.ip_network("100.64.0.0/10"))
            or not ip.is_global)


def parse(url: str) -> tuple[str, str]:
    if not isinstance(url, str) or not url.strip():
        raise UnsafeUrl("URL is empty")
    url = url.strip()
    if len(url) > MAX_URL_LENGTH:
        raise UnsafeUrl("URL too long")
    if any(c in url for c in "\r\n\t\x00 "):
        raise UnsafeUrl("URL contains whitespace or control characters")
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError as e:
        raise UnsafeUrl("Malformed URL") from e
    if parts.scheme.lower() not in ("http", "https"):
        raise UnsafeUrl("Only http and https URLs are allowed")
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise UnsafeUrl("URLs containing credentials are not allowed")
    host = (parts.hostname or "").rstrip(".").lower()
    if not host:
        raise UnsafeUrl("URL has no host")
    if port is not None and port not in (80, 443):
        raise UnsafeUrl("Non-standard ports are not allowed")
    if host in BLOCKED_HOSTNAMES or host.endswith(".localhost") or host.endswith(".internal") or host.endswith(".local"):
        raise UnsafeUrl("Host is not allowed")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
        if host.replace(".", "").isdigit() or host.startswith("0x"):
            raise UnsafeUrl("Obfuscated numeric hosts are not allowed")
    if ip is not None and _ip_is_blocked(ip):
        raise UnsafeUrl("Private, loopback, link-local or reserved addresses are not allowed")
    return url, host


def validate(url: str, resolver=socket.getaddrinfo, allowlist: set[str] | None = None) -> SafeUrl:
    """Validate syntax, optional allowlist, then DNS: every resolved address must be public.
    Callers must re-run validate() on every redirect hop and connect only to resolved_ips."""
    url, host = parse(url)
    if allowlist is not None and not any(host == d or host.endswith("." + d) for d in allowlist):
        raise UnsafeUrl("Retailer domain is not on the supported list")
    try:
        infos = resolver(host, None)
    except OSError as e:
        raise UnsafeUrl("Host could not be resolved") from e
    ips = tuple(sorted({i[4][0] for i in infos}))
    if not ips:
        raise UnsafeUrl("Host could not be resolved")
    for s in ips:
        if _ip_is_blocked(ipaddress.ip_address(s.split("%")[0])):
            raise UnsafeUrl("Host resolves to a blocked address")
    return SafeUrl(url, host, ips)
