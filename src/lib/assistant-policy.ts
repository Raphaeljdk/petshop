import { normalize } from './storefront-catalog'
export const topics = [
  'saudacao',
  'produtos',
  'servicos',
  'planos',
  'agendar',
  'remarcar',
  'pedidos',
  'endereco',
  'horarios',
  'equipe',
  'gestao',
  'saude',
  'ajuda',
] as const
export type Topic = (typeof topics)[number]
export function topicFor(message: string): Topic {
  const s = normalize(message)
  if (
    /medicament|diagnostic|vomit|sangr|convuls|doente|sintoma|remedio|dose|veneno|intoxic|ferida|diarreia|dor\b|sangue|antibiotico|comprimido/.test(
      s,
    )
  )
    return 'saude'
  if (
    /fatur|vendemos|mais venderam|mais vendidos|demanda|previsao|profissional mais|funcionario|campanhas tiveram|planos estao proximos|repor|reposicao|client.{0,8}inativ|planos ativos|ocupacao|desempenho|ticket medio/.test(
      s,
    )
  )
    return 'gestao'
  if (/pedido|rastre|minha compra/.test(s)) return 'pedidos'
  if (/remarc|reagend|(?:trocar|mudar|alterar).{0,24}(?:horario|data|agendamento)/.test(s)) return 'remarcar'
  if (/agend|marcar|reserv|remarc|cancel|vaga|horario disponivel/.test(s)) return 'agendar'
  if (/onde|endereco|localiza|chegar/.test(s)) return 'endereco'
  if (/horario|funciona|abre|fecha/.test(s)) return 'horarios'
  if (/atendente|pessoa|humano|contato|whatsapp/.test(s)) return 'equipe'
  if (/planos?|assinatura|pacote/.test(s)) return 'planos'
  if (/banho|tosa|servico|hidrata/.test(s)) return 'servicos'
  if (/^(oi|ola|bom dia|boa tarde|boa noite)[ !?.]*$/.test(s)) return 'saudacao'
  return 'produtos'
}
export function productQuery(message: string) {
  const raw = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  return normalize(raw.replace(/(?:ate|menos de|no maximo)\s*(?:r\$\s*)?\d+(?:[.,]\d+)?/g, ' '))
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 2 &&
        ![
          'quero',
          'gostaria',
          'preciso',
          'produto',
          'produtos',
          'recomenda',
          'recomende',
          'para',
          'meu',
          'minha',
          'comprar',
          'tem',
          'voces',
          'algo',
          'mostrar',
          'buscar',
          'por',
          'uma',
          'reais',
        ].includes(w),
    )
    .join(' ')
    .trim()
}
export function ceiling(message: string) {
  const m = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/(?:ate|menos de|no maximo)\s*(?:r\$\s*)?(\d+(?:[.,]\d+)?)/)
  return m ? Number(m[1].replace(',', '.')) : null
}
