#!/usr/bin/env bash
set -euo pipefail
# Only this validation branch uses this script. Tests run with dummy, non-production settings.
env -i PATH="$PATH" HOME="$HOME" CI=true DATABASE_URL=postgresql://user:pass@127.0.0.1:5432/matilha NEXTAUTH_SECRET=release-build-secret-release-build-secret SIGGMA_BASE_URL=https://example.invalid SIGGMA_CLIENT_ID=build SIGGMA_CLIENT_SECRET=build SIGGMA_EMP=1-1 MERCADO_PAGO_ENABLED=false bash -e <<'RELEASE_TESTS'
bunx prisma generate --schema=prisma/schema.prisma
bun test tests/gravata-whatsapp-policy.test.ts
bun test tests/meta-whatsapp-webhook.test.ts
bun test tests/catalogo-servicos-matilha.test.ts
bun test tests/agenda-horarios-portal.test.ts
bun test tests/comanda-pagamento-policy.test.ts
bun test tests/agenda-escala-semanal.test.ts
bun test tests/fiscal-preview.test.ts
bun test tests/nfe-xml-modelo55.test.ts
bun test tests/fiscal-nfe-email.test.ts
bun test tests/nfe-assinatura-a1.test.ts
bun test tests/nfe-validacao-xsd.test.ts
bun test tests/sefaz-sp-nfe-homologacao.test.ts
bun test tests/fiscal-diagnostico-sefaz.test.ts
bun test tests/nfe-homologacao-lock.test.ts
bun test tests/fiscal-prontidao-producao.test.ts
bun test tests/fiscal-simples-produto.test.ts
bun test tests/fiscal-consulta-automatica.test.ts
bun test tests/fiscal-importacao-zetta.test.ts
bun test tests/fiscal-xml-entrada.test.ts
bun test tests/product-sku-groups.test.ts
bun test tests/product-brands.test.ts
bun test tests/delivery-bulk-policy.test.ts
bun test tests/atendimento-ficha.test.ts
bun test tests/kanban-dates.test.ts
bun test tests/operational-access.test.ts
bun test tests/admin-requests.test.ts
bun test tests/admin-invitation-email.test.ts
bun test tests/agenda-bloqueios.test.ts
bun test tests/agenda-visibilidade.test.ts
bun test tests/marketplace-product-match.test.ts
node --test tests/marketplace-recovery.test.cjs
bun test tests/marketplace-publish-policy.test.ts
bun test tests/sale-stock-policy.test.ts
bun test tests/sku-reconciliation-audit.test.ts
bun test tests/portal-care.test.ts
bun test tests/portal-pet-blog.test.ts
bun test tests/portal-payments.test.ts
bun test tests/portal-gift-phone.test.ts
bun test tests/portal-gift-credit-phone.test.ts
bun test tests/mobile-whatsapp-position.test.ts
bun test tests/fiscal-sku-reuse.test.ts
bun run test:customer-experience
bun run test:dashboard
bun run lint
echo RELEASE_TESTS_PASSED
RELEASE_TESTS
bun run build:code-only
