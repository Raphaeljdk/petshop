# Assistente Husky

A loja, o início da área do tutor e o dashboard administrativo oferecem o botão **Conversar com o Husky**. A conversa começa por iniciativa do visitante. Minimizar conserva a sessão da tela. Encerrar apaga a conversa e registra a preferência de desativação neste dispositivo. O texto livre não é gravado no banco. No portal autenticado, a agenda pode ser aberta dentro da conversa. A confirmação utiliza o mesmo formulário, a escala e as regras de pagamento do portal.

A rota POST /api/public/assistente aceita uma pergunta de até 450 caracteres. As respostas de produtos consultam o catálogo com estoque e preço atuais. O titular dos pedidos vem da sessão. A gestão verifica o papel ADMIN no servidor antes de consultar indicadores. Configurações em /api/admin/gestao/assistente exibem o consumo mensal ao gestor. A estimativa de reposição considera as últimas quatro semanas e ao menos dez unidades vendidas. Perguntas sobre sintomas e medicação são encaminhadas ao veterinário.

O funcionamento local dispensa serviços pagos. O administrador pode interromper o assistente com MATILHA_HUSKY_DISABLED. Para habilitar a classificação externa, a operação precisa aprovar MATILHA_AI_APPROVED, MATILHA_AI_PROVIDER (openai ou groq), MATILHA_AI_KEY, MATILHA_AI_MODEL, MATILHA_AI_MONTHLY_REQUESTS, MATILHA_AI_BUDGET_CENTS e MATILHA_AI_MAX_CENTS_PER_REQUEST. Configure o teto unitário de acordo com o preço do modelo contratado. Antes de cada chamada, o sistema reserva esse teto sob bloqueio no PostgreSQL. O valor reservado é uma estimativa conservadora. Somente palavras selecionadas de um vocabulário público seguem ao provedor. A resposta só pode classificar intenções públicas. O modelo não possui ferramentas para consultar o banco, movimentar estoque, cobrar ou agendar.

O webhook Meta existente verifica a assinatura e o número comercial. O canal exige MATILHA_HUSKY_WHATSAPP_APPROVED, credenciais Meta e MATILHA_HUSKY_WHATSAPP_MONTHLY_LIMIT. O cliente inicia com ATIVAR HUSKY. SAIR ou HUMANO interrompem as respostas automáticas. O histórico técnico contém hash da mensagem, assunto e situação da entrega. Não contém o telefone ou a conversa integral. Uma falha ambígua fica para conferência e não dispara novo envio automático.

A migração 20261204150000_husky adiciona AssistantUsage, AssistantInbound e AssistantOptIn. Para rollback, desligue as integrações, restaure o deployment da fase de gestão e conserve as tabelas. Para verificar, rode bun test tests/husky-assistant.test.ts, a suíte completa com PostgreSQL descartável, o build, TypeScript e lint. Use contas sintéticas na Preview.

## Remarcar pelo Husky

No portal, o tutor pede para remarcar, seleciona o atendimento e escolhe uma data. A conversa mostra o horário anterior e o novo no fuso de Brasília. A troca acontece quando o tutor toca em **Confirmar troca de horário**. O servidor confere titularidade, pet, expediente, profissional, bloqueios e sobreposições dentro da mesma transação usada para atualizar a agenda e o pedido vinculado. O evento `remarcado_cliente` registra a troca. Atendimentos em andamento e divergências de condições são encaminhados à equipe. A transação conserva o vínculo com o pagamento.

## Medir a experiência em uso real

A loja coleta LCP e INP em milissegundos e CLS sem unidade quando a medição está habilitada no cliente e no servidor e o visitante aceita analytics. Nos logs de execução, filtre por `matilha_store_vital`, separe os ambientes e calcule o percentil 75 por métrica no período observado. Registre a quantidade de amostras de cada métrica. Uma visita sem interação pode não gerar INP. As amostras contêm apenas o nome e o valor da métrica.

Para a conferência física, abra a Preview no Safari do iPhone, use uma conta de homologação e um atendimento de teste. Verifique se o teclado permite ler a resposta, se o seletor de datas cabe na tela, se o botão de confirmação continua acessível e se a agenda mostra o horário escolhido. Registre o modelo, a versão do iOS e o resultado.
