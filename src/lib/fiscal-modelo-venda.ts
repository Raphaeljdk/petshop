/** Classificação operacional conservadora; não autoriza emissão. */
export function modeloFiscalMercadoria(venda: {
  canal: string; comandaProcessoId?: string | null; posPagamentoId?: string | null
}): '55' | '65' | null {
  if (venda.canal === 'loja') return '65'
  if (venda.canal === 'site' && venda.comandaProcessoId && venda.posPagamentoId) return '65'
  if (['site', 'amazon', 'mercado_livre', 'mercadolivre'].includes(venda.canal)) return '55'
  return null
}
