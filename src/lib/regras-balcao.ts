/** O cupom substitui todas as ofertas do carrinho. Créditos são meios de pagamento. */
export function precoDaCompra(produto: {preco:number; precoPromo?:number|null}, comCupom:boolean) {
  return comCupom ? produto.preco : produto.precoPromo ?? produto.preco
}

// Mantém o bloqueio de capacidade até a aprovação ou expiração da reserva.
export const reservaPendente = { pagamentoOnlineObrigatorio:true, status:'solicitado' }
export const semReservaPendente = { bookingRequest:{isNot:reservaPendente} }
