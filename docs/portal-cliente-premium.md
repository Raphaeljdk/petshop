# Área do cliente Matilha Prado

O login da loja abre os pets, planos, saldo de sessões, últimas compras e avisos da conta. Em **Meus pets**, o tutor personaliza o perfil, registra comportamento, alergias, restrições e preferências e abre a carteirinha. O QR contém apenas o endereço da carteirinha. Ao ler em outro aparelho, o tutor entra com a própria conta. Os direitos de acesso são conferidos novamente para cada leitura e download.

A página `/carteirinha/[petKey]` e o PDF em `/api/cliente/carteirinhas/[petKey]` usam os dados do cadastro, do perfil, da ficha e dos registros de vacinação do tutor. Há suporte ao histórico importado com vínculo confirmado. O resumo inclui os últimos 50 atendimentos de cada origem e até 50 vacinas informadas. Fotos particulares enviadas ao perfil aparecem no PDF. O servidor não consulta URLs de imagem fornecidas pelo cliente. `pdf-lib` e `qrcode-generator` geram os arquivos localmente.

Na ficha do Kanban, a equipe registra as etapas realizadas após o aceite do check-in. A ação grava um evento com data e operador no histórico existente. A tela do tutor exibe os registros do atendimento. As atualizações concorrentes são serializadas por processo. Em **Minhas compras**, um documento fiscal passa pela verificação do comprador, da NF-e autorizada e da origem do arquivo. A consulta do documento não emite notas.

## Aplicativo

O service worker guarda somente a tela pública de indisponibilidade. Ao retomar a conexão, o botão de recarga abre a página original. Uma atualização assume após as abas da versão anterior se fecharem. O envio de push usa `web-push`, as preferências e a fila de lembretes existente. A configuração exige `PORTAL_PUSH_ENABLED=true`, `WEB_PUSH_VAPID_PUBLIC`, `WEB_PUSH_VAPID_PRIVATE` e `WEB_PUSH_CONTACT`, além da adesão do tutor no navegador. A notificação de tela bloqueada é genérica.

## Homologação e recuperação

A branch de desenvolvimento aponta exclusivamente para o banco `matilha_premium_homologacao` em Preview. O segredo de assinatura é específico do ambiente. As migrações aditivas acrescentam `CustomerPetProfile.details` e a tabela de inscrições de push. Para reverter o aplicativo, selecione o deployment anterior testado e preserve esses dados. Para restaurar o banco, crie e valide uma branch Neon no ponto desejado antes de redirecionar tráfego.

Após `bun install --frozen-lockfile`, rode `bun run build`, `bun run typecheck`, `bun run lint` e `bun test tests` com PostgreSQL local descartável. O teste `node tests/portal-premium-ui.mjs` usa dois tutores temporários e o módulo Playwright indicado por `PLAYWRIGHT_MODULE`. As contas são removidas ao fim do teste. As fotos e dados utilizados nas capturas de teste não pertencem a clientes.
