#!/usr/bin/env bash
# Remote MySQL helper for Railway SSH (ODAY migration). No secrets printed.
set -euo pipefail

resolve_mysql_env() {
  U="${MYSQLUSER:-${MYSQL_USER:-}}"
  P="${MYSQLPASSWORD:-${MYSQL_PASSWORD:-}}"
  D="${MYSQLDATABASE:-${MYSQL_DATABASE:-}}"
  if [ -z "$P" ] && [ -n "${MYSQL_ROOT_PASSWORD:-}" ]; then
    U="root"
    P="$MYSQL_ROOT_PASSWORD"
  fi
  if [ -z "$U" ] || [ -z "$P" ] || [ -z "$D" ]; then
    echo "MySQL env incomplete (need MYSQLUSER/MYSQLPASSWORD/MYSQLDATABASE or MYSQL_ROOT_PASSWORD)" >&2
    exit 2
  fi
  ODAY_MYSQL_U="$U"
  ODAY_MYSQL_P="$P"
  ODAY_MYSQL_D="$D"
}

mysql_cli() {
  mysql -h127.0.0.1 -u"$ODAY_MYSQL_U" -p"$ODAY_MYSQL_P" "$ODAY_MYSQL_D" "$@"
}

usage() {
  echo "usage: $0 env-check|auth-ping|table-count|show-tables|import-stdin" >&2
  exit 1
}

cmd="${1:-}"
[ -n "$cmd" ] || usage
shift || true

case "$cmd" in
  env-check)
    resolve_mysql_env
    printf 'mysql_target_db=%s\n' "$ODAY_MYSQL_D"
    ;;
  auth-ping)
    resolve_mysql_env
    mysql_cli -N -e "SELECT 1"
    ;;
  table-count)
    resolve_mysql_env
    mysql_cli -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE';"
    ;;
  show-tables)
    resolve_mysql_env
    mysql_cli -N -e "SHOW TABLES;"
    ;;
  import-stdin)
    resolve_mysql_env
    exec mysql -h127.0.0.1 -u"$ODAY_MYSQL_U" -p"$ODAY_MYSQL_P" "$ODAY_MYSQL_D"
    ;;
  *)
    usage
    ;;
esac