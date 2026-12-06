export const groomingStages=[['aguardando','Aguardando atendimento'],['banho','Em banho'],['secagem','Em secagem'],['finalizacao','Em finalização'],['pronto','Pronto para retirada']] as const
export function currentStage(events:{acao:string}[]){return events.reduce((index,e)=>Math.max(index,groomingStages.findIndex(([k])=>e.acao==='etapa_'+k)),-1)}
