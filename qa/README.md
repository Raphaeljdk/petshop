# Evidências da operação segura

Os arquivos em `evidence` foram produzidos com dados sintéticos em banco local. Não representam métricas, cobranças, reembolsos ou publicações de produção.

Consulte `docs/operacao-segura-matilha.md` para os limites da validação.

Reprodução em ambiente Linux, com PostgreSQL e Bun instalados:

```sh
bun install --frozen-lockfile
PG_BIN=/caminho/postgres/bin BUN_BIN=/caminho/bun bash scripts/qa-operacao-local.sh integration
PG_BIN=/caminho/postgres/bin BUN_BIN=/caminho/bun PGLITE_PATH=/caminho/node_modules/@electric-sql/pglite bash scripts/qa-operacao-local.sh regression
npm run build:code-only
PG_BIN=/caminho/postgres/bin PLAYWRIGHT_MODULE=/caminho/playwright/index.mjs CHROMIUM_MODULE=/caminho/@sparticuz/chromium/build/esm/index.js bash scripts/qa-operacao-local.sh ui
```

O script inicializa um cluster vazio em `127.0.0.1:55439`, substitui DATABASE_URL e limpa variáveis externas no processo de teste. Requer porta livre e execução sem root, conforme exigência do initdb. Nunca execute testes de escrita contra Neon de produção. `db push` aqui cria exclusivamente o schema no banco local descartável; não valida migrations de produção.
