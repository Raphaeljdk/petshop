/** Identifica a prestação e não as parcelas financeiras. Nenhuma regra ISS é
 * inferida a partir do nome do serviço. Personalizações ficam para revisão.
 */
export function conferirServicosComanda(input:{
 principal:{nome:string;centavos:number;quitado:boolean;vendaIds:string[]}
 sinalCentavos?:number|null;sinalPago:boolean;gravataCentavos?:number|null
 fechamento:boolean
 extras:{id:string;chaveServico:string;nome:string;precoCentavos:number;status:string;pago:boolean;vendaId?:string|null}[]
}){
 const linhas:{id:string;nome:string;centavos:number;vendaIds:string[]}[]=[]
 const pendencias:string[]=[]
 const principal=input.principal
 if(!Number.isSafeInteger(principal.centavos)||principal.centavos<0)pendencias.push('Preço principal inválido.')
 else if(principal.centavos>0)linhas.push({id:'principal',nome:principal.nome,centavos:principal.centavos,vendaIds:[...new Set(principal.vendaIds)]})
 if(!principal.quitado)pendencias.push('Concilie todos os pagamentos do serviço principal.')
 if(!input.fechamento)pendencias.push('Finalize financeiramente a comanda.')
 if((input.gravataCentavos||0)>0)pendencias.push('Classifique separadamente a gravata incluída no agendamento.')
 const ids=new Set<string>()
 for(const extra of input.extras){
  if(ids.has(extra.id))continue
  ids.add(extra.id)
  if(['recusado','cancelado'].includes(extra.status))continue
  if(extra.chaveServico==='gravata-personalizada'){
   if(extra.precoCentavos>0)pendencias.push('Classifique separadamente a gravata adicional.')
   continue
  }
  if(extra.status!=='realizado'){pendencias.push('Adicional não realizado: '+extra.nome);continue}
  if(!Number.isSafeInteger(extra.precoCentavos)||extra.precoCentavos<0){pendencias.push('Valor inválido: '+extra.nome);continue}
  if(extra.precoCentavos===0)continue
  if(!extra.pago||!extra.vendaId){pendencias.push('Pagamento não conciliado: '+extra.nome);continue}
  linhas.push({id:extra.id,nome:extra.nome,centavos:extra.precoCentavos,vendaIds:[extra.vendaId]})
 }
 return {linhas,totalCentavos:linhas.reduce((n,x)=>n+x.centavos,0),sinalRecebidoCentavos:input.sinalPago?(input.sinalCentavos||0):0,pendencias:[...new Set(pendencias)],
  // O sinal é informação de conciliação; não reduz a base de serviços prestados.
  classificacaoTributaria:'a_validar' as const,emissaoHabilitada:false as const}
}
