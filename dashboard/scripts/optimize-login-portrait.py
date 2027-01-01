"""
Copy the login portrait master into dashboard, mobile, and repo-root paths.

Do not re-grade, sharpen, or convert to AVIF. The published login uses the
original WebP as-is so facial detail and tonal range stay intact.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(
    sys.argv[1]
    if len(sys.argv) > 1
    else ROOT / "src" / "assets" / "owner-portrait-desktop.webp"
)
OUT_DIR = ROOT / "src" / "assets"
MOBILE_IMAGE_DIR = ROOT.parent / "oday-mobile" / "assets" / "images"

SYNC_DESKTOP_WEBP = [
    ROOT.parent / "owner-portrait-desktop.webp",
    ROOT.parent / "oday-mobile" / "assets" / "images" / "owner-portrait-desktop.webp",
    ROOT.parent / "oday-mobile" / "assets" / "images" / "owner-portrait.webp",
    OUT_DIR / "owner-portrait.webp",
]


def main() -> None:
    if not SRC.is_file():
        raise SystemExit(f"Source not found: {SRC}")

    master = OUT_DIR / "owner-portrait-desktop.webp"
    if SRC.resolve() != master.resolve():
        master.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SRC, master)

    img = Image.open(master)
    print(f"master {img.size[0]}x{img.size[1]} {img.mode} {img.format}")

    for target in SYNC_DESKTOP_WEBP:
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(master, target)

    MOBILE_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(master, MOBILE_IMAGE_DIR / "owner-portrait-mobile.webp")
    shutil.copy2(master, OUT_DIR / "owner-portrait-mobile.webp")
    print("Synced original WebP to dashboard, mobile, and repo root.")


if __name__ == "__main__":
    main()
