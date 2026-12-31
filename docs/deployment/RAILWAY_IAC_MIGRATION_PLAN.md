# Railway Infrastructure as Code — migration plan (ODAY / desirable-presence)

**Status:** Plan only — **no IaC apply or cutover without explicit approval.**  
**Hard cutoff:** Config as Code (`railway.toml` / `railway.json`) **stops being read on 2027-01-01** ([docs](https://docs.railway.com/config-as-code)).  
**Today’s date context:** plan prepared 2026-12-31.

## Current state (inventory)

| Item | Value |
|------|--------|
| Project | `desirable-presence` (`86e7dbdc-cd18-4133-bf32-eae336c25b8c`) |
| Environment | `production` (`a6915832-e516-4411-9355-d2974aac1aaf`) |
| App service | `oday-os` (`ba7ed28b-861f-4ed0-9784-b43def0e3fec`) |
| MySQL service | `MySQL` (private) |
| Public API | `https://oday-os-production.up.railway.app` |
| Config as Code (repo) | Root [`railway.toml`](../../railway.toml) — Dockerfile builder, health check, replicas |
| Duplicate file | [`deploy/railway/railway.toml`](../../deploy/railway/railway.toml) (same content; Railway uses **root** via dashboard path) |
| App volume | `/var/www/html/storage` (persistent) |
| MySQL volume | Railway-managed (persistent) |
| Variables | Dashboard + `deploy/railway/railway-variables.paste.env` (gitignored, not in repo) |

**Deprecation behavior until cutoff:** On each deploy, existing legacy services still read `railway.toml` at the configured path; CaC **overrides** dashboard build/deploy settings for that service. New services cannot opt into CaC.

**After 2027-01-01:** If the Config File path is still set but only CaC exists in the repo, builds may fall back to auto-detect unless IaC or dashboard owns settings.

## Goals

1. Move to **Infrastructure as Code** (`.railway/railway.ts`) managing the **whole project graph** in `production`.
2. **Preserve:** MySQL data, app storage volume data, all environment variables, custom domain, Docker builder settings, health checks, replica count, volume mounts, service names.
3. **No** subscription upgrade, **no** Vercel cutover as part of this work.
4. **No** `railway config migrate cutover` until a tested IaC file is approved and a deploy has been validated.

## What CaC → IaC maps to (oday-os)

From root `railway.toml` (must appear in generated or hand-tuned IaC):

| CaC setting | IaC intent |
|-------------|------------|
| `builder = DOCKERFILE` | Docker build, `dockerfilePath`: `deploy/railway/Dockerfile` |
| `watchPatterns` | Redeploy triggers / watch patterns on service |
| `healthcheckPath` | `/api/oday/mobile/health` |
| `healthcheckTimeout` | `300` |
| `restartPolicyType` | `ON_FAILURE` |
| `restartPolicyMaxRetries` | `5` |
| `numReplicas` | `1` |

**MySQL:** Plugin service — must be declared in IaC as database resource (not in `railway.toml` today). Confirm volume and private networking in generated file.

**Not in CaC today (dashboard-only):** Volume mount path, public domain, variable values, `${{MySQL.*}}` references — IaC should **import** current environment via CLI, not recreate empty services.

## Recommended phases (approval gates)

### Phase A — Discovery (read-only, **approved to run**)

Run from linked repo (`railway link` → `oday-os`):

```powershell
railway status
railway config migrate              # preview only; writes nothing
railway config migrate status         # if prior partial migrate
```

Deliverables:

- Saved console output (or committed **redacted** summary).
- Screenshot/export of dashboard: volumes, domains, MySQL plugin, variables **names** only (no secret values).

**Gate A:** You approve preview matches production intent.

### Phase B — Generate authoring file (**requires approval**)

```powershell
railway config migrate --apply
# Do NOT use --delete-files yet
```

This writes `.railway/railway.ts` locally. **Does not** change Railway cloud yet (per Railway docs).

**Gate B:** PR review of `.railway/railway.ts`:

- Two services: `oday-os`, `MySQL`
- Docker settings match `deploy/railway/Dockerfile`
- Volume mount `/var/www/html/storage` on `oday-os`
- Domain `oday-os-production.up.railway.app` (or equivalent)
- No accidental removal of env vars in `railway config plan`

### Phase C — Plan diff (read-only)

```powershell
railway config plan
```

**Stop** if CLI reports a service still managed by CaC that blocks IaC.

**Gate C:** `plan` shows only expected drift (ideally none or metadata-only). No destructive resource deletes.

### Phase D — Apply IaC to environment (**requires approval**)

```powershell
railway config plan --apply
```

Confirm: no new paid resources, no DB wipe, no volume unmount.

**Gate D:** Post-apply dashboard matches Phase A inventory.

### Phase E — Cutover (clears Config File path per service) (**requires approval**)

```powershell
railway config migrate cutover
```

Effects (per Railway):

- Clears Config File path on linked services; **does not** delete volumes or change variables.
- **Does not** auto-redeploy; **next** deploy stops reading `railway.toml`.

After cutover: trigger **one** deploy from `main`, verify health/CORS/migrations.

Rollback: `railway config migrate undo` (restores paths from `.railway/.cac-migration.json`).

### Phase F — Cleanup repo (**after successful deploy post-cutover**)

- Remove root `railway.toml` and duplicate `deploy/railway/railway.toml` only when cutover + green deploy are confirmed.
- Update `deploy/railway/README.md` and `RAILWAY_DASHBOARD.md` to point at IaC.

## Risk register

| Risk | Mitigation |
|------|------------|
| Dual management (CaC + IaC) | Do not `plan --apply` until `config migrate status` is clean; one cutover moment |
| Lost Docker builder after cutoff | Complete IaC + cutover before **2027-01-01**; interim keep `railway.toml` in repo |
| Env var drift | Export var **names** from dashboard; use `railway config plan` before apply |
| MySQL data | IaC apply must not replace plugin with empty DB; review plan for `delete` |
| Storage volume | Never remove volume resource in IaC; only mount path `/var/www/html/storage` |

## Timeline suggestion

| When | Action |
|------|--------|
| 2026 Q1 (post DB migration) | Phase A–B preview + PR review |
| Before 2026-06 | Phases C–E on staging clone if available, else production maintenance window |
| Well before 2027-01-01 | Cutover + deploy verified |

## Explicit non-goals (this plan)

- No `railway config migrate cutover` without your sign-off.
- No deletion of `railway.toml` in git until post-cutover.
- No changes to Vercel, DNS cutover, or Railway billing tier.

## References

- [Infrastructure as Code](https://docs.railway.com/infrastructure-as-code)
- [Migrating from Config as Code](https://docs.railway.com/infrastructure-as-code#migrating-from-config-as-code)
- [CLI `railway config`](https://docs.railway.com/cli/config)
- [Config as Code (deprecated)](https://docs.railway.com/config-as-code)