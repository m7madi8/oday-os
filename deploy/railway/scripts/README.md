# Railway operator scripts

| Script | Purpose | Repo |
|--------|---------|------|
| `remote-mysql-helper.sh` | Helper for operator MySQL tunnels | **Tracked** |
| `run-production-migration.ps1` | Production DB + storage cutover (guarded) | **Local only until approval** |
| `execute-production-migration.ps1` | Wrapper with confirmations | **Local only until approval** |

Do not run production migration scripts without explicit operator sign-off. See `docs/deployment/PRODUCTION_READINESS_FINAL_20261231.md`.