export type ServicoReserva = {
  chave:string
  nome:string
  precoCentavos:number
  duracaoMinutos:number
}

export const separadorReserva = ' · '

// O mesmo nome fica na reserva, no calendário e na comanda. Nunca aceitar
// uma lista parcialmente resolvida ou confundir uma combinação com um item.
export function combinarServicos(opcoes:ServicoReserva[], busca:string, porChave=false) {
  const campo = porChave ? 'chave' : 'nome'
  const partes = busca.split(porChave ? ',' : separadorReserva)
  const itens:ServicoReserva[] = []
  for (const parte of partes) {
    const candidatos = opcoes.filter(s => s[campo] === parte)
    if (candidatos.length !== 1) return null
    const item = candidatos[0]
    if (item.nome.includes(separadorReserva) || item.chave.includes(',') ||
        itens.some(s => s.chave === item.chave || s.nome === item.nome) ||
        !Number.isSafeInteger(item.precoCentavos) || item.precoCentavos <= 0 ||
        !Number.isSafeInteger(item.duracaoMinutos) || item.duracaoMinutos <= 0) return null
    itens.push(item)
  }
  const nome = itens.map(s => s.nome).join(separadorReserva)
  const duracaoMinutos = itens.reduce((n,s) => n + s.duracaoMinutos, 0)
  const precoCentavos = itens.reduce((n,s) => n + s.precoCentavos, 0)
  if (!nome || nome.length > 140 || duracaoMinutos > 1440 || precoCentavos > 2147483147) return null
  return { nome, chave: itens.map(s => s.chave).join(','), duracaoMinutos, precoCentavos, itens }
}
