#!/usr/bin/env bash
# Fresh synthetic PostgreSQL only. Never accepts a remote DATABASE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PG_BIN:?Informe o diretório de initdb e pg_ctl}"
: "${BUN_BIN:=bun}"
mode="${1:-integration}"
case "$mode" in integration|regression|ui) ;; *) echo 'Use integration, regression ou ui'; exit 2;; esac
qadata=$(mktemp -d "${TMPDIR:-/tmp}/matilha-qa.XXXXXX")
"$PG_BIN/initdb" -D "$qadata" -U postgres -A trust --locale=C -E UTF8 >/dev/null
cleanup() { "$PG_BIN/pg_ctl" -D "$qadata" -m fast stop >/dev/null || true; }
trap cleanup EXIT
"$PG_BIN/pg_ctl" -D "$qadata" -l "$qadata/server.log" -o "-p 55439 -h 127.0.0.1 -c unix_socket_directories=''" start
export DATABASE_URL=postgresql://postgres@127.0.0.1:55439/postgres
# No gateway, mail, marketplace or production credentials enter the test process.
qa_env=(env -i "PATH=$PATH" "HOME=$HOME" "DATABASE_URL=$DATABASE_URL")
if [[ "$mode" == regression ]]; then
 "${qa_env[@]}" node - <<'JS'
const {PrismaClient}=require('@prisma/client'); const db=new PrismaClient();
db.$executeRawUnsafe('CREATE DATABASE matilha_auth_test').finally(()=>db.$disconnect());
JS
 export DATABASE_URL=postgresql://postgres@127.0.0.1:55439/matilha_auth_test
 qa_env=(env -i "PATH=$PATH" "HOME=$HOME" "DATABASE_URL=$DATABASE_URL" "PGLITE_PATH=${PGLITE_PATH:-}")
fi
"${qa_env[@]}" node_modules/.bin/prisma db push --skip-generate
case "$mode" in
 integration) "${qa_env[@]}" "$BUN_BIN" test tests/operacao.integration.test.ts ;;
 regression)
  files=()
  for file in tests/*.test.*; do [[ "$file" == *integration* ]] || files+=("$file"); done
  "${qa_env[@]}" "$BUN_BIN" test "${files[@]}" ;;
 ui)
  : "${PLAYWRIGHT_MODULE:?Informe o módulo Playwright instalado}"
  : "${CHROMIUM_MODULE:?Informe o módulo Chromium instalado}"
  "${qa_env[@]}" "PLAYWRIGHT_MODULE=$PLAYWRIGHT_MODULE" "CHROMIUM_MODULE=$CHROMIUM_MODULE" node tests/operacao-ui.mjs ;;
esac
