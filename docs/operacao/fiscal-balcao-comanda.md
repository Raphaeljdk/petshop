# Fiscal no balcão e na comanda — etapa de preparação
- Caixa loja: rascunho de mercadorias modelo 65 após venda concluída. Sem série, número ou protocolo atribuídos.
- Comanda: mercadorias pagas no POS são candidatas ao modelo 65; pagamentos online mantêm o fluxo modelo 55. A contabilidade deve validar essa classificação operacional antes de habilitar o emissor.
- O rascunho único por venda preserva registros existentes (incluindo notas externas), não cria outra venda, não altera sinal/saldo ou estoque, não envia documentos nem os marca autorizados.
- Fechamento POS/financeiro reaproveita vendas concluídas, sem acionar pagamento. A fila fiscal permite recuperar rascunhos faltantes; falha fiscal não desfaz pagamento confirmado.
- Serviços: conciliar sinal e saldo do mesmo atendimento e verificar competência, adicionais realizados e itens de classificação incerta (ex. gravata). Não emitir uma NFS-e por parcela sem validação. A tela de conferência não é DPS nem documento autorizado.
- Bloqueios: NF-e 55 não deve ser preparada/importada para mercadoria presencial de comanda POS. Não usar o mesmo número/série do emissor 55 na NFC-e.
- Próxima etapa obrigatória: validar credenciamento NFC-e SP, CSC e identificador, série própria, método de pagamento e regras/XSD; validar NFS-e municipal/nacional, códigos de serviço, ISS e DPS. Integrar autorização/reconsulta e cancelamento por ambiente, XML autorizado, DANFE NFC-e térmico 58/80 mm, PDF e entrega de e-mail idempotente. Nenhum recibo de pagamento deve ser exibido como documento fiscal.
- Não publicar esta etapa como emissor completo. Testar os dois emissores reais exclusivamente em homologação/produção restrita, com banco separado antes da promoção.

## Etapa 2 — integração e documentos
- Conferência dos serviços por prestação, sem tratar sinal/saldo como serviços separados; extras agrupados são discriminados uma vez por ID. Classificações incertas e pagamentos não conciliados são sinalizados.
- Adaptadores de transporte NFC-e SP e DPS nacional restritos a homologação/produção restrita. Envios desligados por padrão; exigem reserva persistida, assinatura e validação de esquema. Não há ação de transmissão no checkout nesta etapa. Nenhum envio fiscal externo feito.
- PDFs NFC-e de 58/80 mm e DANFSe A4 a partir de XML autorizado de produção vinculado, com identificação e protocolo conferidos. O DANFSe segue o layout A4; não inventar documento fiscal térmico de serviço.
- XML/PDF no histórico fiscal e na área contábil; fila de e-mail reaproveita idempotência e aceita somente modelo autorizado de emissor próprio indicado. A operação manual continua exigindo configuração e confirmação.
- O transporte ainda não está ligado a uma sequência/reserva persistente nova e a geração da DPS/NFC-e ainda precisa de implementação e validação de classificação. As rotas existentes de emissão do modelo 55 não foram habilitadas para 65.
