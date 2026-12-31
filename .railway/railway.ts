/**
 * Railway IaC — AUTHORING FILE (not applied to cloud until `railway config migrate cutover`).
 *
 * Generate/update from production:
 *   railway link
 *   railway config migrate --apply
 *
 * Review against railway.toml:
 *   - builder: DOCKERFILE → deploy/railway/Dockerfile
 *   - healthcheckPath: /api/oday/mobile/health
 *   - numReplicas: 1
 *   - MySQL plugin + volume /var/www/html/storage
 *
 * See docs/deployment/RAILWAY_IAC_MIGRATION_PLAN.md
 */

// Placeholder until `railway config migrate --apply` is run on an authenticated workstation.
export default {};