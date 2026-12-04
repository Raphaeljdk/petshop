# Clube Matilha Prado

O tutor consulta **Minha carteira Matilha** no início da sua conta. O extrato reúne os pontos do programa existente, benefícios adicionais, validade, uso e estornos. A carteira também consulta os cupons individuais, vales emitidos e indicações do titular. Em **Meus pets**, o código de indicação abre um convite compartilhável pelo WhatsApp. O convidado confirma o vínculo ao entrar na conta, antes da primeira compra. A recompensa de indicação continua dependendo da conversão verificada no fluxo existente.

## Configuração e auditoria

Em **Relacionamento → Configurações do Clube Matilha**, a gestão cria rascunhos de regras, níveis, medalhas e metas. O ambiente precisa da aprovação comercial expressa para receber `MATILHA_CLUB_APPROVED=true`. Cada publicação exige outra ação do administrador autenticado. O banco começa sem regras adicionais. O encerramento preserva a vigência e o histórico. Para mudar critérios, encerre a versão anterior e publique uma nova.

Cada regra define sua origem, unidade, valor, percentual em pontos-base, mínimo, teto, prazo e limites de uso. Um ponto-base representa 0,01%. Valores monetários são inteiros em centavos. A consulta da carteira e o resgate reconciliam as origens na vigência da regra. A base de compras desconta o frete e distribui o desconto proporcionalmente entre os produtos elegíveis. O atendimento precisa estar finalizado com comanda principal paga. O plano automático precisa de parcela aprovada. Para planos manuais, a confirmação individual só gera benefícios fixos sem exigência de valor. A indicação aponta para uma venda paga verificada. A data do aniversário vem do cadastro do pet. Campanhas e ações manuais exigem referência da operação e justificativa. O extrato discrimina créditos expirados e estornos.

A reserva de pontos usa o bloqueio transacional do resgate atual. Em cada lote de bônus são consumidos primeiro os pontos com vencimento mais próximo. O índice único por cliente, regra e origem impede duplicação. Um estorno tem uma referência única ao lançamento original. Pontos já usados continuam identificados quando vence um lote. O caixa mantém seus meios de pagamento atuais. A carteira prepara créditos e cashback para consulta com limites configuráveis. O uso financeiro exige definição de tratamento comercial e fiscal do benefício. O presente admite vencimento opcional somente quando acordado e informado pela gestão no momento da emissão. Vales existentes conservam sua validade original e identificação por telefone ou e-mail conforme a emissão.

## Integração, testes e retorno

`GET /api/cliente/clube` lê o extrato do titular. `POST` no mesmo endereço atualiza os lançamentos a partir dos registros efetivos. Os endpoints administrativos em `/api/admin/clube` exigem papel ADMIN e validam a origem das alterações. O sistema conserva a regra de pontos por compras e os cupons existentes. As consultas privadas enviam `Cache-Control: private, no-store`.

No servidor próprio atrás de um proxy HTTPS, defina `MATILHA_PUBLIC_ORIGIN` com a origem canônica. A origem e o host recebido devem coincidir. Na Vercel os domínios fornecidos pelo deployment são reconhecidos automaticamente.

A migração `20261203083000_clube_matilha` acrescenta tabelas, índices e duas colunas opcionais. Para testar, aplique o schema em PostgreSQL descartável com nome `matilha_auth_test` e rode `bun test tests/club-premium.test.ts`. A suíte testa habilitação, duas titularidades, concessão concorrente, expiração, estorno e valores inteiros. A homologação usa banco dedicado. Para retornar, encerre as regras ativas, desabilite a concessão adicional e restaure o deployment anterior. Preserve lançamentos e resgates. Se houver benefícios reais emitidos, concilie a carteira antes de retornar o atendimento.
