# Matilha Prado — operação segura

Registro de implementação iniciado em 26/12/2026; atualizado em 27/12/2026 (Brasília).

## Situação da entrega

Esta entrega cobre **parte do escopo**, não a conclusão dos 17 itens solicitados. O usuário autorizou publicar a versão validada em 27/12/2026. A situação histórica abaixo descreve a auditoria inicial; a atualização de preparação da publicação está no final. Base auditada: `df69241875c75f0b0001ee2c73090a5da7396782`.

## Funcionalidades implementadas nesta branch

- Aviso profissional como primeiro destaque, imagem no desktop e texto acessível responsivo no celular; mantém os demais destaques.
- Menu **Operação e disponibilidade** exclusivo do administrador: aviso editável, suspensão, previsão informativa de retorno, limites diário/simultâneo, intervalo e bloqueios emergenciais. Configuração auditada e com controle de versão para impedir sobrescrita concorrente.
- Suspensão ativa por padrão, inclusive sem configuração gravada. Backend rejeita novas reservas online, remarcações pelo cliente e cobranças de atendimento pelo site. A confirmação de pagamentos já iniciados continua disponível pelos webhooks existentes; a suspensão não desfaz transações no provedor.
- Reativação exige registro da autorização expressa da Matilha Prado. Previsão de retorno nunca reativa automaticamente.
- Agendamento interno preservado, com verificação da capacidade; limites globais e intervalos integrados à disponibilidade existente por profissional/serviço/raça. Reservas transacionais mantêm o bloqueio de concorrência já existente.
- Comanda apresenta status operacional e financeiro separados, total, pago, saldo, responsável, datas e histórico. Sinal e complementação existentes são considerados; cobranças agrupadas não são contadas duas vezes. Valores de taxas/estornos desconhecidos permanecem sem valor inventado.
- **Pedidos e Solicitações** no menu: agendamentos, produtos vendidos pelo site, planos e vales, com filtros, abas e paginação. Personalizações/imagens identificadas no pedido e acesso aos módulos de gestão na mesma tela.
- **Analytics do Site**: filtros de datas (incluindo 23/12/2026), série diária, solicitações, cadastros e situação atual dos pedidos criados no período. Receita exibida é dos pedidos criados no período com aprovação registrada, não recebimento bancário. Cadastros incluem todos os canais. Métricas de tráfego indisponíveis são identificadas como tal.
- Alertas não disparam novamente todo o histórico ao entrar na administração; avisos continuam agrupados por categoria.

## Matriz do escopo solicitado

| Item | Situação nesta branch | Trabalho restante |
|---|---|---|
| 1. Aviso/suspensão | Implementado e validado localmente | Publicação e validação real após backup |
| 2. Disponibilidade | Parcial: limites globais, intervalo, bloqueios e capacidade existente por profissional/raça | Capacidade configurável por recurso, lista de espera, exceção administrativa auditada, comprovar atualização entre sessões em produção |
| 3. Comandas | Parcial: resumo e separação visual | Todos os novos estados, pagamentos arbitrários parciais/múltiplos, taxas e estornos detalhados |
| 4. Pedidos | Parcial: quatro fontes existentes centralizadas | Demais solicitações comerciais, ações uniformes e produto individual no módulo de entregas |
| 5. Notificações | Correção pontual de repetição | Central persistente, leitura individual/coletiva, prioridades, som e permissões por funcionário; não confundir entrega de mensagem com leitura |
| 6. Estornos | Auditoria e pesquisa do provedor | Ledger, integração idempotente, estorno parcial/integral, crédito consentido, devoluções externas e homologação |
| 7. Prejuízos | Pendente | Lançamentos sem duplicidade, caixa, DRE e contabilidade |
| 8. Fiscal/cancelamentos | Pendente | Integração por documento/emissor, protocolos/XML, validação contábil; estorno não cancela nota |
| 9. Homologação financeira | Parcial: testes locais de regras sem gateway | Executar os 20 cenários com contas de teste e validação em todos os módulos |
| 10. Cancelar/reagendar | Fluxos existentes preservados; novos bloqueios sem cancelamento automático | Cancelamento em lote, alternativas, devolução vinculada e comunicações |
| 11. Analytics | Parcial e sem métricas inventadas | Coleta futura completa consentida e integração; histórico Vercel indisponível |
| 12. Dashboard | Novos acessos no menu | Indicadores e atalhos completos solicitados |
| 13. Infraestrutura | Auditoria parcial | Carga realista, consultas lentas/quotas Neon confirmado, backup/restauração, revisão completa APIs/webhooks |
| 14. Regras anteriores | Preservadas no código; regressão local executada | Homologação integral com quatro perfis e provedores |
| 15. Testes | Resultados reais descritos abaixo | Matriz integral, segurança completa, migrações e teste externo dos provedores |
| 16. Publicação | Não realizada | Confirmar destino Neon, backup/restauração, completar homologação, revisar, merge e deploy |
| 17. Relatório | Este relatório parcial | Relatório final após conclusão efetiva |

## Auditoria externa observada em 26/12/2026

### Vercel

Projeto `petshop` (`prj_iP7JEKAhxGRuEhNZPOrPvowDw0pc`), equipe `team_Xo206PSON8e5VvKHKbC1j8TZ`. Deployment observado READY: `dpl_9cm9vcK4YKqQZsx5qrY66P5erkfn`, base `df69241`, domínio https://www.matilhaprado.com.br. Nenhum novo deployment foi iniciado nesta execução.

O plano retornado pela API é Hobby. A consulta de acessos de 23/12/2026 retornou `web_analytics_not_enabled`. A consulta de logs desse dia retornou retenção insuficiente. Portanto não é possível reconstruir visitantes/acessos desse dia por essas duas fontes. Isso não significa zero acessos. Não foi contratado ou habilitado serviço pago.

Nos logs de 26/12 entre aproximadamente 16h05 e 16h35 (Brasília), houve 15 erros no webhook Mercado Livre relacionados ao SKU `8595602528851` duplicado em dois cadastros. O erro informa que a venda ficou pendente e o estoque não foi alterado. Não foi efetuada conciliação por suposição; é necessário identificar o produto físico e vínculos dos anúncios.

O código usa `build:code-only` na Vercel. A rotina cron de expiração configurada é diária; o código também expira reservas em acessos à disponibilidade. Não afirmar que uma tarefa roda precisamente a cada duas horas. A regra de vencimento de duas horas e a execução do trabalhador são aspectos diferentes.

### Neon

Consultas somente leitura no projeto `misty-union-09796780`, branch `br-purple-haze-bdt1du9p` (`matilha-prado-import/import`), database `neondb`: 86 tabelas; estrutura e configuração financeira compatíveis com o código; gateway configurado fora de sandbox. **Ainda não está comprovado que este é o banco utilizado pela produção atual.** Os valores secretos não foram divulgados.

A variável DATABASE_URL de produção na Vercel é sensível e retornou somente metadados (`decrypted:false`). Foi solicitada confirmação do projeto/branch, ainda pendente. Não se deve fazer backup/migração no banco presumido nem apresentar suas contagens como métricas verificadas de produção.

### Integrações e segurança

Locks transacionais, confirmação financeira, cancelamento vencido e verificação de permissões existentes foram preservados. A nova suspensão usa o mesmo lock global da agenda. Requisições ao gateway têm timeout de 12 segundos e mantêm idempotência; timeout não é tratado como prova de ausência de cobrança. Pagamento genérico de atendimento verifica a suspensão dentro do lock antes do envio ao gateway; um pagamento já enviado antes da suspensão poderá ser confirmado pelo provedor.

O WebSocket existente aponta para serviço próprio e a disponibilidade desse serviço na Vercel não foi comprovada. A configuração operacional é atualizada no cliente por consulta periódica de 30 segundos. Não declarar isso como implantação comprovada de entrega instantânea por WebSocket.

O modelo Notificacao existente registra SMS/e-mail/WhatsApp e status de envio; esse status não representa leitura do funcionário. O contador existente ainda precisa ser substituído pela central persistente solicitada.

Documentação do Mercado Pago consultada, sem realizar transações:
- https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-api/refund-order/post
- https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-management/refunds-cancellations

## Banco de dados e preservação

Nenhuma alteração no schema Prisma/migrations nesta etapa. As configurações usam registros novos no ManagementAudit existente, chave `matilha:operacao:config`, com ator, antes/depois e autorização de reativação separada. Não há atualização em massa de clientes, agenda, vendas ou estoque. Os testes usaram somente PostgreSQL local descartável, com dados sintéticos e sem credenciais de pagamento.

## Testes executados

- 396 testes de regressão em 76 arquivos: 0 falhas, 823 asserções. Incluem 14 testes da nova política de operação/comanda, seis da política de alertas e um de timeout/idempotência com gateway substituído por mock. Log `qa/evidence/regression.log`.
- 10 testes de integração com PostgreSQL local real: 0 falhas, 37 asserções. Abrangem bloqueio de criação/cobrança, acesso negado a cliente/funcionário/contador, proteção de origem, configuração auditada, conflito de versão, limites na última vaga com 20 concorrentes (somente uma reserva aceita), dados públicos restritos, pedidos e analytics. Autenticação simulada nos testes de rota; não equivalem à homologação completa dos quatro perfis.
- 6 verificações de navegador Chromium: aviso inicial, celular sem overflow, administrador salva suspensão, central consulta banco, analytics informa histórico insuficiente, ausência de exceções JavaScript nos fluxos exercitados. Autenticação assinada somente para usuário sintético no ambiente local.
- Build de produção `npm run build:code-only`: aprovado com Next 16.5.2 e Prisma 6.19.2, dependências do lock instaladas. O build foi repetido após as correções finais antes do commit.
- `git diff --check`: sem erros na revisão realizada.

Não foram executados pagamentos/estornos reais, emissão/cancelamento fiscal real ou a matriz completa de homologação dos 20 cenários. `prisma db push` no banco vazio de QA não equivale à validação do histórico de migrations em uma cópia de produção.

Evidências visuais locais: `qa/evidence/aviso-desktop.png`, `aviso-mobile.png`, `operacao-desktop.png`, `analytics-desktop.png`.

## Operação após publicação futura

1. Confirmar que a configuração está suspensa, aviso ativo e previsão apenas informativa.
2. Configurar limites usando capacidade real; não inventar números. Bloqueios de água/energia/equipe não cancelam agendas já criadas.
3. Administradores continuam pela agenda interna. A capacidade é respeitada; não existe nova autorização de exceção nesta etapa.
4. Não reativar até obter autorização expressa da Matilha Prado, registrada no ERP.
5. Consultar comanda para saldo; fechar atendimento não comprova quitação. Taxas/estornos em conciliação requerem conferência financeira.

## Publicação e rollback pendentes

Confirmar o endpoint/projeto/branch de produção sem enviar senha no chat. Fazer backup consistente, guardar fora do repositório com acesso restrito e testar restauração em ambiente isolado antes de alterações remotas. Comparar schema/migrations com a cópia confirmada. Concluir testes restantes, revisar o diff, verificar novamente a regra de `[release]`, só então integrar e publicar. Não alterar planos.

Registrar SHA, deployment, horários, validação de APIs e logs após publicação. Um rollback para a base antiga remove o bloqueio efetivo do backend; portanto não é um rollback operacionalmente seguro sem preservar o bloqueio por um patch equivalente ou controle de entrada. Não restaurar backup do banco sobre dados novos por rotina; preservar transações ocorridas depois do backup.

## Arquivos alterados nesta etapa

- `docs/operacao-segura-matilha.md`
- `public/images/vitrine/aviso-importante.png`
- `qa/README.md`
- `qa/evidence/analytics-desktop.png`
- `qa/evidence/aviso-desktop.png`
- `qa/evidence/aviso-mobile.png`
- `qa/evidence/operacao-desktop.png`
- `scripts/qa-operacao-local.sh`
- `src/app/api/admin/pedidos/route.ts`
- `src/app/api/admin/site-analytics/route.ts`
- `src/app/api/cliente/solicitacoes-agendamento/pagamento/route.ts`
- `src/app/api/cliente/solicitacoes-agendamento/route.ts`
- `src/app/api/comandas/[id]/route.ts`
- `src/app/api/operacao/route.ts`
- `src/app/api/pagamento/criar/route.ts`
- `src/components/admin/AdminPanel.tsx`
- `src/components/admin/CustomerExperienceAdmin.tsx`
- `src/components/admin/OperacaoView.tsx`
- `src/components/admin/PedidosView.tsx`
- `src/components/admin/PortalEditorialAdmin.tsx`
- `src/components/admin/SiteAnalyticsView.tsx`
- `src/components/atendimentos/ComandaAtendimento.tsx`
- `src/components/auth/AuthScreen.tsx`
- `src/components/cliente-portal/ClientAgendamentos.tsx`
- `src/components/landing/StoreHero.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/hooks/use-admin-alerts.ts`
- `src/hooks/use-operacao.ts`
- `src/lib/admin-alert-policy.ts`
- `src/lib/catalogo-agenda-publica.ts`
- `src/lib/comanda-financeiro.ts`
- `src/lib/mercado-pago-orders.ts`
- `src/lib/operacao-policy.ts`
- `src/lib/operacao.ts`
- `src/lib/pedidos-policy.ts`
- `src/lib/remarcar-agendamento.ts`
- `tests/admin-alert-policy.test.ts`
- `tests/catalogo-servicos-matilha.test.ts`
- `tests/contabilidade-agenda.test.cjs`
- `tests/erp-local.test.ts`
- `tests/gateway-timeout.test.ts`
- `tests/operacao-policy.test.ts`
- `tests/operacao-ui.mjs`
- `tests/operacao.integration.test.ts`

Logs preservados no commit: `qa/evidence/build.log`, `integration.log`, `regression.log` e `browser.log`.

## Preparação da publicação — 27/12/2026

Após autorização expressa para publicar a versão preparada, a identificação do banco foi aprofundada sem abrir DATABASE_URL: três IDs públicos do catálogo no domínio oficial, respectivos preços e estoques correspondem à branch `matilha-prado-import/import`. Os outros candidatos consultados (`matilha-prado-prod`, `petshop-matilha-prado`, branch production do projeto import e `freitas-corp-pet-erp/main`) não possuem a tabela Produto dessa aplicação. A associação é baseada nessa comparação de dados e estrutura, não na leitura da credencial da Vercel.

Backup pontual criado no mesmo projeto Neon: `backup-pre-release-206-20261227`, ID `br-misty-paper-bdxdoztb`, origem `br-purple-haze-bdt1du9p`, projeto `misty-union-09796780`, LSN `0/6526230`, criado em `2026-12-27T11:59:14Z`. A cópia foi aberta para leitura independentemente: 86 tabelas e contagens idênticas de clientes, pets, produtos, vendas, reservas, comandas, agendamentos e notas. Isso valida a legibilidade da cópia; não houve restauração sobre produção nem teste completo de desastre. Sem alteração de plano. O intervalo de suspensão padrão do provedor foi mantido.

A origem não contém configuração operacional salva; o novo código inicia com suspensão e aviso ativos por padrão. Nenhuma migration é necessária. O merge de publicação usará `[release]`. SHA definitivo, deployment e validação pós-publicação serão registrados após a confirmação da Vercel. Os itens restantes da matriz continuam pendentes e não serão classificados como entregues por esse deploy.

## Publicação confirmada — 27/12/2026

PR #206 integrada à main. Commit de produção: `978673e717db4c86fde789f12817d20b47989d94`, mensagem `[release] Publicar operacao segura e aviso da Matilha Prado`. Deployment `dpl_Eac9vKbrMbtBaAbpYr8zRp2vZUQt` confirmado READY e associado ao domínio oficial.

- Site: https://www.matilhaprado.com.br
- Deployment: https://petshop-m7a4bfw52-raphaeljdks-projects.vercel.app
- Inspeção: https://vercel.com/raphaeljdks-projects/petshop/Eac9vKbrMbtBaAbpYr8zRp2vZUQt
- GET /api/operacao em produção: HTTP 200, avisoAtivo=true e suspenso=true, previsão de retorno não definida.
- GET /api/admin/pedidos e /api/admin/site-analytics sem autenticação: HTTP 403.
- Conferência visual no domínio oficial: aviso legível no carrossel e botão de agendamento suspenso.
- Consulta imediata de logs error/fatal do novo deployment: nenhum registro na janela consultada (11:52:34Z–12:02:34Z). Não representa monitoramento contínuo.
- Validação anterior à publicação: 396 testes de regressão, 10 testes de integração PostgreSQL e 6 verificações de interface aprovados, além do build de produção. Evidências em qa/evidence.
- Nenhuma migration, cobrança ou devolução real realizada. Backup descrito acima preservado.

Esta publicação entrega apenas o escopo parcial documentado nesta PR. Estornos completos, integração fiscal de cancelamentos, perdas/DRE, capacidade por recurso, lista de espera e demais itens pendentes da matriz não se tornam concluídos com a publicação. A reativação dos agendamentos continua dependente de autorização expressa da Matilha Prado.

Rollback de aplicação: promover o deployment anterior ou reverter o merge por novo commit de release, após avaliar a manutenção obrigatória da suspensão de agendamentos. A cópia Neon deve ser preservada; não restaurar sobre dados novos sem conciliação.
