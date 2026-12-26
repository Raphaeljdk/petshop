import type { Prisma } from '@prisma/client'
import { modeloFiscalMercadoria } from './fiscal-modelo-venda'
import { db } from '@/lib/db'

/**
 * Registra um rascunho de NF-e de forma idempotente para uma venda concluída.
 * NÃO transmite à SEFAZ, NÃO cria XML/chave/protocolo e NÃO marca autorização.
 * Deve ser chamado após persistir a venda/pagamento. Falhas não invalidam o pagamento.
 */
export async function ensureFiscalDraftForSale(vendaId: string, client: Pick<Prisma.TransactionClient, 'venda' | 'configuracaoFiscal' | 'notaFiscal'> = db) {
  const venda = await client.venda.findUnique({
    where: { id: vendaId },
    select: {
      id: true, status: true, total: true, canal: true, posPagamentoId: true, comandaProcessoId: true,
      itens: { take: 1, select: { id: true } },
    },
  })
  if (!venda || venda.status !== 'concluida' || !(venda.total > 0) || !venda.itens.length) return null
  const modelo = modeloFiscalMercadoria(venda)
  if (!modelo) return null
  // A série 55 não pode ser reutilizada para o modelo 65.
  const config = modelo === '55' ? await client.configuracaoFiscal.findUnique({
    where: { id: 'matilha-prado' },
    select: { serieNfe: true },
  }) : null
  // A constraint UNIQUE(vendaId) protege contra reenvio de webhook e tarefas simultâneas.
  // update:{} preserva inclusive notas autorizadas ou canceladas anteriormente.
  return client.notaFiscal.upsert({
    where: { vendaId },
    create: { vendaId, modelo, status: 'rascunho', serie: modelo === '55' ? config?.serieNfe || 1 : null },
    update: {},
    select: { id: true, vendaId: true, status: true, modelo: true },
  })
}
