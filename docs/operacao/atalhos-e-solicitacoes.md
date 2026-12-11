# Painel administrativo — atalhos, solicitações e convites

## Personalizações de gravatas

O portal salva a personalização no registro `BookingRequest` durante a reserva de banho. A aba **Gravatas personalizadas** lista pedidos pendentes (com nome e/ou imagem) e seu histórico, independentemente de envio pelo WhatsApp ou da aprovação do pagamento. Abra o pedido para visualizar a foto, baixar o arquivo, consultar tutor, data, ideia e status de pagamento/WhatsApp. Visualizar remove o aviso de novo pedido; concluir registra apenas o atendimento interno e não altera pagamentos, agendamentos ou regras de envio. A reabertura é possível para solicitações ainda ativas.

A migração `20261211170000_admin_gravatas` adiciona datas de visualização e conclusão, sem modificar dados de reservas anteriores. Pedidos antigos não visualizados podem aparecer como novos no primeiro acesso.

## Avisos internos

Quando um administrador está com o painel aberto, a consulta autenticada a `/api/admin/alertas` é atualizada a cada 15 segundos e ao retornar à janela. Alertas flutuantes levam ao módulo relacionado: gravatas novas, agendamentos aguardando resposta, histórias com consentimento aguardando revisão e pedidos de planos/vales-presente. O sino e os atalhos exibem contagens. O WhatsApp continua independente e mantém a política existente de envio após pagamento integral confirmado. Não é uma caixa de mensagens do WhatsApp e não envia push com o painel fechado.

## Equipe e convites

- **Equipe / funcionário:** perfil KANBAN, sem funções administrativas. Os e-mails operacionais autorizados de André e Aleksander mantêm agenda, banhos, bloqueios da própria agenda e entregas; os demais funcionários ficam limitados ao Kanban.
- **Administrador:** acesso administrativo completo, concedido somente pela opção explícita de administrador.
- **Contador:** consulta contábil, sem alterações de vendas ou notas.

Convites novos vinculam o perfil ao hash do token no servidor; alterar o formulário de cadastro não eleva privilégios. Convites antigos de equipe gerados pelo painel e ainda não utilizados são restritos a KANBAN. Contas existentes e convites já utilizados não são alterados; o bootstrap administrativo via script continua compatível. Os códigos expiram em 48 horas e só podem ser usados uma vez pelo e-mail autorizado.

Para enviar por e-mail, reutiliza-se a configuração Resend do portal: `RESEND_API_KEY`, `INVITATION_EMAIL_FROM` (ou o remetente já configurado em `RESEND_FROM_EMAIL`), `APP_URL` (HTTPS, ou `NEXTAUTH_URL`) e opcional `INVITATION_EMAIL_REPLY_TO`. O botão indica se o provedor aceitou o envio; se faltar configuração ou a entrega não for confirmada, copie o mesmo link de ativação individual. Não é necessário gerar outro código.
