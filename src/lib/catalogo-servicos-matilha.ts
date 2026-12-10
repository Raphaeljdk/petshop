import { SERVICOS_ESTETICOS_MATILHA } from './agenda-servicos'
import { chaveRaca, lerPrecosPorRaca } from './precos-por-raca'
import { lerGruposPorte, gruposPorteConfirmaveis, grupoParaRaca } from './servicos-grupos-porte'

/**
 * Fonte unica para a configuracao interna. A chave nunca vem de dados de clientes.
 * Os registros nao habilitam automaticamente reserva ou publicacao de valores.
 */
export function slugServico(nome: string): string {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// Chave determinística: o banco impede o mesmo serviço personalizado duas vezes.
export function chaveServicoPersonalizado(nome: string): string {
  return 'personalizado-' + slugServico(nome)
}

export const CATALOGO_ESTETICO_MATILHA = [...SERVICOS_ESTETICOS_MATILHA.map((nome) => ({
  chave: nome === 'Tosa raspada' ? 'banho-e-tosa' : nome === 'Tosa comercial' ? 'tosa-modalidade-a-definir' : slugServico(nome),
  nome,
})), { chave: 'pacotes-de-banho', nome: 'Pacotes de banho por raça' }]

export type ConfiguracaoServico = {
  chave: string
  nome?: string | null
  precoCentavos: number | null
  precosPorRaca?: unknown
  gruposPorte?: unknown
  duracaoMinutos: number | null
  regrasPreco: string | null
  observacoes: string | null
  confirmado: boolean
  updatedAt: Date | string | null
}

export function possuiPrecoOuRegra(precoCentavos: number | null, regrasPreco: string | null, precosPorRaca?: unknown) {
  return precoCentavos !== null || !!regrasPreco?.trim() || lerPrecosPorRaca(precosPorRaca).length > 0
}

export function configuracaoPodeSerConfirmada(data: {
  precoCentavos: number | null
  duracaoMinutos: number | null
  regrasPreco: string | null
  precosPorRaca?: unknown
}) {
  return data.duracaoMinutos !== null && possuiPrecoOuRegra(data.precoCentavos, data.regrasPreco, data.precosPorRaca)
}

export function listarServicosParaConfiguracao(registros: ConfiguracaoServico[]) {
  const porChave = new Map(registros.map((item) => [item.chave, item]))
  const personalizados = registros
    .filter(item => item.chave.startsWith('personalizado-') && !!item.nome?.trim())
    .map(item => ({ chave: item.chave, nome: item.nome!.trim() }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return [...CATALOGO_ESTETICO_MATILHA, ...personalizados].map((servico) => ({
    ...servico,
    precoCentavos: servico.chave === 'escovacao-de-dentes' ? 1500 : servico.chave === 'desembolo' ? 200 : porChave.get(servico.chave)?.precoCentavos ?? null,
    precosPorRaca: lerPrecosPorRaca(porChave.get(servico.chave)?.precosPorRaca),
    gruposPorte: lerGruposPorte(porChave.get(servico.chave)?.gruposPorte),
    gruposConfirmados: Boolean(porChave.get(servico.chave)?.confirmado && (["desembolo","escovacao-de-dentes"].includes(servico.chave)?porChave.get(servico.chave)?.duracaoMinutos:gruposPorteConfirmaveis(porChave.get(servico.chave)?.gruposPorte))),
    duracaoMinutos: porChave.get(servico.chave)?.duracaoMinutos ?? null,
    regrasPreco: servico.chave === 'desembolo' ? 'R$ 2,00 por minuto efetivamente realizado' : porChave.get(servico.chave)?.regrasPreco ?? null,
    observacoes: porChave.get(servico.chave)?.observacoes ?? null,
    confirmado: porChave.get(servico.chave)?.confirmado ?? false,
    updatedAt: porChave.get(servico.chave)?.updatedAt ?? null,
  }))
}

/** Catálogo e escala são independentes. Valores históricos não confirmados nunca viram uma cobrança. */
export function catalogoPorRaca(registros: ConfiguracaoServico[], raca: string | null) {
  const todos = listarServicosParaConfiguracao(registros)
  const opcoes:Array<{chave:string;nome:string;precoCentavos:number;duracaoMinutos:number}>=[]
  const pendentes:Array<{chave:string;nome:string}>=[]

  for (const s of todos) {
    // Pacotes são configuração comercial interna, não um banho avulso reservável.
    if (s.chave === 'pacotes-de-banho') continue
    if (s.chave === 'desembolo' || s.chave === 'escovacao-de-dentes') {
      // Desembolo é cobrado pelo tempo real na loja; não cobrar estimativa antecipada.
      if (s.chave === 'escovacao-de-dentes' && s.confirmado && s.duracaoMinutos)
        opcoes.push({chave:s.chave,nome:s.nome,precoCentavos:1500,duracaoMinutos:s.duracaoMinutos})
      else pendentes.push({chave:s.chave,nome:s.nome})
      continue
    }
    if (!raca?.trim()) continue
    const grupo=grupoParaRaca(s.gruposPorte,raca)
    const anterior=s.precosPorRaca.find(p=>chaveRaca(p.raca)===chaveRaca(raca))
    if(s.confirmado && grupo && grupo.precoCentavos!==null && grupo.duracaoMinutos!==null) {
      opcoes.push({chave:s.chave,nome:s.nome,precoCentavos:grupo.precoCentavos,duracaoMinutos:grupo.duracaoMinutos})
    } else if(grupo || anterior || s.gruposPorte.some(g=>g.racas.some(r=>chaveRaca(r)===chaveRaca(raca)))) {
      pendentes.push({chave:s.chave,nome:s.nome})
    }
  }
  return { todos, opcoes, pendentes }
}
