import struct
import time

import jwt
import pytest

from app.domain import image_validation, url_safety


def fake_resolver(mapping):
    def r(host, port):
        if host not in mapping:
            raise OSError("nx")
        return [(2, 1, 6, "", (ip, 0)) for ip in mapping[host]]
    return r


@pytest.mark.parametrize("url", [
    "file:///etc/passwd", "javascript:alert(1)", "ftp://x.com/a", "gopher://x",
    "http://localhost/x", "http://127.0.0.1/", "http://10.0.0.5/", "http://192.168.1.1", "http://169.254.169.254/latest/meta-data",
    "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://0.0.0.0/", "http://2130706433/", "http://0x7f000001/",
    "https://user:pass@shop.example/", "https://shop.example@evil.com/", "http://metadata.google.internal/",
    "https://shop.example:8080/", "https://shop.example/a b", "http://100.64.0.1/", "", "http://",
])
def test_ssrf_blocked(url):
    with pytest.raises(url_safety.UnsafeUrl):
        url_safety.validate(url, resolver=fake_resolver({"shop.example": ["93.184.216.34"], "evil.com": ["93.184.216.35"]}))


def test_dns_rebinding_to_private_blocked():
    with pytest.raises(url_safety.UnsafeUrl):
        url_safety.validate("https://rebind.example/", resolver=fake_resolver({"rebind.example": ["93.184.216.34", "10.1.2.3"]}))


def test_allowlist_and_ok():
    r = fake_resolver({"shop.example": ["93.184.216.34"], "www.shop.example": ["93.184.216.34"]})
    ok = url_safety.validate("https://www.shop.example/p/1?x=1", resolver=r, allowlist={"shop.example"})
    assert ok.host == "www.shop.example"
    with pytest.raises(url_safety.UnsafeUrl):
        url_safety.validate("https://shop.example.evil.com/", resolver=fake_resolver({"shop.example.evil.com": ["93.184.216.34"]}), allowlist={"shop.example"})


def png(w, h, extra=b""):
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", w, h) + b"\x08\x02\x00\x00\x00" + b"\x00" * 20 + extra


def test_image_validation():
    info = image_validation.inspect(png(640, 480))
    assert info.mime == "image/png" and (info.width, info.height) == (640, 480)
    assert image_validation.inspect(png(640, 480, b"eXIf....")).has_exif
    with pytest.raises(image_validation.InvalidImage):
        image_validation.inspect(png(10, 10))
    with pytest.raises(image_validation.InvalidImage):
        image_validation.inspect(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>" + b" " * 40)
    with pytest.raises(image_validation.InvalidImage):
        image_validation.inspect(b"\x00" * (image_validation.MAX_BYTES + 1))


def test_jpeg_dimensions():
    sof = b"\xff\xc0" + struct.pack(">H", 17) + b"\x08" + struct.pack(">HH", 300, 400) + b"\x00" * 10
    app1 = b"\xff\xe1" + struct.pack(">H", 8) + b"Exif\x00\x00"
    info = image_validation.inspect(b"\xff\xd8" + app1 + sof + b"\x00" * 20)
    assert (info.width, info.height) == (400, 300) and info.has_exif
