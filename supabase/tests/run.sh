#!/usr/bin/env bash
# Tests the community database rules on a throwaway local Postgres.
# Usage: PGHOST=/path/to/socket PGPORT=5433 bash supabase/tests/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="loomgate_test_$$"
psql -U postgres -qc "create database $db" >/dev/null
trap 'psql -U postgres -qc "drop database $db" >/dev/null' EXIT
psql -U postgres -d "$db" -q -v ON_ERROR_STOP=1 -f "$here/mock_supabase.sql"
psql -U postgres -d "$db" -q -v ON_ERROR_STOP=1 -f "$here/../migrations/0001_community.sql"
psql -U postgres -d "$db" -q -v ON_ERROR_STOP=1 -f "$here/../migrations/0001_community.sql"   # running it twice must work
psql -U postgres -d "$db" -q -v ON_ERROR_STOP=1 -f "$here/community.test.sql"
