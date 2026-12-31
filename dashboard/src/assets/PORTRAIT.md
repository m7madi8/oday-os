# Login portrait assets

| File | Use |
|------|-----|
| `owner-portrait-desktop.{avif,webp}` | Split login (≥981px), 520×752 |
| `owner-portrait-mobile.{avif,webp}` | Stacked login (≤980px), top crop |

**Regenerate** (after replacing the master with a higher-resolution photograph):

```bash
python dashboard/scripts/optimize-login-portrait.py [path-to-master.webp]
```

The repository master is currently **520×752px**. That is sufficient for ~1× mobile widths but **not** for razor-sharp 1440p/4K desktop halves without a new source (≥1560px wide recommended). The script does not upscale or synthesize facial detail.