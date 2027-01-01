# Login portrait assets

| File | Use |
|------|-----|
| `owner-portrait-desktop.webp` | Login visual on every breakpoint |
| `owner-portrait.webp` | Same master, shared copy |

The published login uses the original WebP. Do not re-encode with grayscale, autocontrast, unsharp, or AVIF — that crushed the photograph.

```bash
python dashboard/scripts/optimize-login-portrait.py [path-to-master.webp]
```
