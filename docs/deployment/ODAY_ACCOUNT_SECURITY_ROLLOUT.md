# ODAY OS — Managed account security rollout (not activated)

Baseline: production main 6e2311b19eac0366149908bf7df801a15f1fb103. This branch is for isolated CI only. No actual account, credentials, financial records or production variables were changed.

## Findings

- The mobile precheck previously returned MFA status for a submitted identifier.
- The self-hosted login throttle returned unlimited. An ambiguous username could select the first matching email; wildcard characters were not escaped.
- Older ODAY tokens lack independent expiry and device/session management. Existing Invoice Ninja tokens are stored as bearer strings.
- A technical administrator with the native admin flag is not isolated from financial/API operations.
- A production-safe transactional mail sender has not been verified. Therefore account activation must remain OFF.

## Foundation and decisions

Five additive tables store role bindings, session metadata, recovery token hashes, temporary grants and append-only application security events (no destructive schema changes). Existing user/company IDs and password hashing remain intact. Managed ODAY sessions use random 64-character secrets, SHA-256 digests in the existing company token table, and 30-day expiration. TokenAuth checks managed roles and explicitly denies all support routes except its dedicated account, logout, diagnostic and temporary summary endpoints. Legacy token issuance cannot authenticate a managed role using the protected TokenAuth routes. Existing unbound accounts remain compatible until the explicit opt-in.

TOTP uses the installed Google2FA library and encrypted enrollment secrets. A support login with password proof but without MFA receives no session; a new login with a non-replayed TOTP or one-time hashed recovery code is required. Owner MFA is optional. Existing MFA is preserved. Password change or reset revokes company tokens and invalidates reset tokens; reset does not remove MFA. Bcrypt remains the repository's compatible password hasher (12 character minimum, reject >72 bytes); a global Argon2id switch would require carefully testing existing hashes and legacy clients.

## Permission matrix

| Capability | Owner | Technical support |
| --- | --- | --- |
| Existing business operations under existing company policies | Yes | No |
| Own password, profile/security and sessions | Yes | Yes |
| Enable MFA | Optional | Mandatory at login |
| Sanitized diagnostics and backup outcome | Yes | Yes |
| Authorize/revoke support access | Yes | No |
| Temporary read-only record counts (15/30/60/120 min) | Grant/revoke | Only while grant valid |
| View individual business data, amounts or attachments as support | — | No |
| Financial writes, owner password, impersonation, token creation as support | — | No |
| Application security event deletion/editing | No API | No API |

Scoped record counts only are intentional: no arbitrary data browsing or financial write elevation. Do not represent infra access as restricted by application roles. GitHub/Railway/database admins with deploy or DB access retain the ability to modify code/database; owner should control these accounts, MFA, backups and provider access. Application audit records are not tamper-proof against a database administrator.

## Safe activation sequence — stop until requirements verified

1. Keep ODAY_ACCOUNT_SECURITY_ENABLED=false, ODAY_ACCOUNT_SECURITY_EMAIL_ENABLED=false. Deploy only after isolated CI succeeds and separate release review. Take and verify a fresh paired production SQL/storage backup with isolated restore as previously documented.
2. Configure a verified transactional sender (e.g., verified domain and Resend SMTP credentials) via Railway secrets; do not commit keys or addresses. Use SMTP TLS verification, not log/array/failover-to-log transports. Check actual end-to-end delivery to an authorized test email using the production transport. Do not claim email delivery based on code tests.
3. Confirm actual existing owner and support memberships WITHOUT printing passwords, tokens or full DB rows. Run dry-run ONLY with the separately verified emails:
   ```bash
   php artisan oday:configure-account-security --owner-email='<owner>' --support-email='<support>'
   ```
   If accounts, ownership flags or company memberships differ, stop. Do not create duplicates or silently transfer ownership. Existing account IDs remain unchanged.
4. Before activation, verify active Railway/Vercel SHAs, additive migration status and real-device UI/print/backup compatibility. Enable both environment toggles only after mail verification, owner-approved interruption and backup. Run the same configure command with --apply only with explicit approval. It intentionally revokes existing sessions and requires both users to create passwords privately. Do not rerun or automatically retry it.
5. Each account opens the canonical site, chooses استعادة الحساب أو تعيين كلمة المرور, enters their own email, opens the private 30-minute link and sets a new password. Support enrolls TOTP and securely stores one-time recovery codes. Owner may enable MFA in Settings. Sign in separately on web, Windows and iOS/Android; verify owner access, support deny and a temporary scope grant. Do not email passwords or share recovery links/codes.
6. Rollback before binding: restore prior application deployment; leave additive tables intact. AFTER binding, do not simply roll back TokenAuth or disable the managed guard (old code could authorize legacy tokens). Stop the rollout, preserve DB/volume and restore a tested compatible guard; use owner-approved recovery. Never migrate:rollback or restore over live financial data blindly.

## Remaining acceptance items

Actual email delivery and owner activation are blocked pending verified sender and account membership confirmation. Real-device and active-session tests need authorized devices. Legacy alternate auth surfaces beyond TokenAuth, password reset and listed protected routes require further independent review before final security sign-off. Sanitized diagnostics include API/DB/storage, failed job counts and backup outcome, not raw logs or sensitive details. Alerts for noninteractive restore, mail delivery, and complete sync/job health require further integration. No native rebuild intended for canonical UI, but installed shell support must be verified on actual devices. No claim of full production readiness.
