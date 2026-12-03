import type { Prisma } from '@prisma/client'
import { paidSaleWhere } from './sales-policy'
export const semEmissaoFiscal:Prisma.VendaWhereInput={OR:[
 {notaFiscal:null},
 {notaFiscal:{is:{status:'rascunho',chaveAcesso:null,emissorDocumentoId:null,emissaoSolicitadaEm:null,numero:null,protocolo:null}}}
]}
export const vendasPagasFiscal:Prisma.VendaWhereInput={OR:[paidSaleWhere,{status:'concluida',mercadoPagoStatus:'paid_gift'}]}
// Não excluir marketplace: a fila é de candidatos à conferência, não autorização de emissão.
export const candidatosFiscal:Prisma.VendaWhereInput={AND:[vendasPagasFiscal,semEmissaoFiscal,{total:{gt:0},itens:{some:{}}}]}
