"""Upload validation for image search (spec §6, §18). Sniffs real bytes, not the client's MIME claim."""
from __future__ import annotations

import struct
from dataclasses import dataclass

MAX_BYTES = 8 * 1024 * 1024
MIN_DIM, MAX_DIM = 64, 8000


class InvalidImage(ValueError):
    pass


@dataclass(frozen=True)
class ImageInfo:
    mime: str
    width: int
    height: int
    size: int
    has_exif: bool


def _png(b: bytes) -> tuple[int, int, bool]:
    w, h = struct.unpack(">II", b[16:24])
    return w, h, b"eXIf" in b[:65536]


def _jpeg(b: bytes) -> tuple[int, int, bool]:
    i, exif = 2, False
    while i + 9 < len(b):
        if b[i] != 0xFF:
            raise InvalidImage("corrupt JPEG")
        marker = b[i + 1]
        seglen = struct.unpack(">H", b[i + 2:i + 4])[0]
        if marker == 0xE1 and b[i + 4:i + 8] == b"Exif":
            exif = True
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h, exif
        i += 2 + seglen
    raise InvalidImage("JPEG dimensions not found")


def _webp(b: bytes) -> tuple[int, int, bool]:
    chunk = b[12:16]
    if chunk == b"VP8X":
        w = int.from_bytes(b[24:27], "little") + 1
        h = int.from_bytes(b[27:30], "little") + 1
        return w, h, bool(b[20] & 0x08)
    if chunk == b"VP8 ":
        w, h = struct.unpack("<HH", b[26:30])
        return w & 0x3FFF, h & 0x3FFF, False
    if chunk == b"VP8L":
        bits = int.from_bytes(b[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1, False
    raise InvalidImage("unsupported WebP")


def inspect(data: bytes) -> ImageInfo:
    if len(data) > MAX_BYTES:
        raise InvalidImage("Image is larger than 8 MB")
    if len(data) < 32:
        raise InvalidImage("File is too small to be an image")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime, (w, h, ex) = "image/png", _png(data)
    elif data.startswith(b"\xff\xd8\xff"):
        mime, (w, h, ex) = "image/jpeg", _jpeg(data)
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        mime, (w, h, ex) = "image/webp", _webp(data)
    else:
        raise InvalidImage("Only JPEG, PNG or WebP images are accepted")
    if not (MIN_DIM <= w <= MAX_DIM and MIN_DIM <= h <= MAX_DIM):
        raise InvalidImage(f"Image dimensions must be between {MIN_DIM} and {MAX_DIM} px")
    return ImageInfo(mime, w, h, len(data), ex)
