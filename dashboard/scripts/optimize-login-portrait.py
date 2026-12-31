"""
Re-encode login portrait from the repo master (no upscaling, no generative edits).

Master: src/assets/owner-portrait-desktop.webp (520×752). Supply a higher-res
original at the same path (or OWNER_PORTRAIT_SOURCE) to regenerate all variants.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(
    sys.argv[1]
    if len(sys.argv) > 1
    else ROOT / "src" / "assets" / "owner-portrait-desktop.webp"
)
OUT_DIR = ROOT / "src" / "assets"
BG = (17, 18, 16)  # --black-950

SYNC_DESKTOP_WEBP = [
    ROOT.parent / "owner-portrait-desktop.webp",
    ROOT.parent / "oday-mobile" / "assets" / "images" / "owner-portrait-desktop.webp",
    ROOT.parent / "oday-mobile" / "assets" / "images" / "owner-portrait.webp",
    OUT_DIR / "owner-portrait.webp",
]
MOBILE_IMAGE_DIR = ROOT.parent / "oday-mobile" / "assets" / "images"


def load_master(path: Path) -> Image.Image:
    img = Image.open(path).convert("RGBA")
    flat = Image.new("RGBA", img.size, (*BG, 255))
    flat.alpha_composite(img)
    gray = ImageOps.grayscale(flat.convert("RGB"))
    gray = ImageOps.autocontrast(gray, cutoff=1)
    gray = gray.filter(ImageFilter.UnsharpMask(radius=1.2, percent=135, threshold=3))
    return gray


def save_variants(gray: Image.Image) -> None:
    w, h = gray.size
    desktop_webp = OUT_DIR / "owner-portrait-desktop.webp"
    desktop_avif = OUT_DIR / "owner-portrait-desktop.avif"
    mobile_webp = OUT_DIR / "owner-portrait-mobile.webp"
    mobile_avif = OUT_DIR / "owner-portrait-mobile.avif"

    gray.save(desktop_webp, format="WEBP", quality=94, method=6, lossless=False)
    gray.save(desktop_avif, format="AVIF", quality=82)

    mobile_h = min(h, int(w * 1.05))
    mobile = gray.crop((0, 0, w, mobile_h))
    mobile.save(mobile_webp, format="WEBP", quality=94, method=6)
    mobile.save(mobile_avif, format="AVIF", quality=82)

    print(f"master {w}x{h}")
    print(f"desktop webp {desktop_webp.stat().st_size} avif {desktop_avif.stat().st_size}")
    print(f"mobile crop {mobile.size} webp {mobile_webp.stat().st_size}")


def sync_copies() -> None:
    for target in SYNC_DESKTOP_WEBP:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(OUT_DIR / "owner-portrait-desktop.webp", target)
    MOBILE_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(OUT_DIR / "owner-portrait-mobile.webp", MOBILE_IMAGE_DIR / "owner-portrait-mobile.webp")
    shutil.copy2(OUT_DIR / "owner-portrait-mobile.avif", MOBILE_IMAGE_DIR / "owner-portrait-mobile.avif")


def main() -> None:
    if not SRC.is_file():
        raise SystemExit(f"Source not found: {SRC}")
    gray = load_master(SRC)
    if gray.width < 1200:
        print(
            f"WARNING: source is {gray.width}x{gray.height}px — below Retina hero "
            "(recommend ≥1560px wide master for 4K split login).",
            file=sys.stderr,
        )
    save_variants(gray)
    sync_copies()
    print("Synced variants to dashboard, mobile, and repo root.")


if __name__ == "__main__":
    main()