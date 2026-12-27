import { describe, expect, test } from 'bun:test'
import { lerPrecosPorRaca, precosPorRacaSchema } from '../src/lib/precos-por-raca'
import {
  CATALOGO_ESTETICO_MATILHA,
  chaveServicoPersonalizado,
  slugServico,
  configuracaoPodeSerConfirmada,
  listarServicosParaConfiguracao,
  catalogoPorRaca,
} from '../src/lib/catalogo-servicos-matilha'

describe('Catálogo estético sem valores fictícios', () => {
  test('cada serviço confirmado pela loja recebe chave única e estável', () => {
    expect(CATALOGO_ESTETICO_MATILHA.length).toBe(11)
    expect(CATALOGO_ESTETICO_MATILHA.find(s=>s.chave==='pacotes-de-banho')?.nome).toBe('Pacotes de banho por raça')
    expect(new Set(CATALOGO_ESTETICO_MATILHA.map((s) => s.chave)).size).toBe(11)
    expect(CATALOGO_ESTETICO_MATILHA.find((s) => s.chave === 'limpeza-de-ouvidos')?.chave).toBeUndefined()
    expect(CATALOGO_ESTETICO_MATILHA.some((s) => /hospedagem/i.test(s.nome))).toBe(false)
  })

  test('retorna dados pendentes, sem inventar preço ou duração', () => {
    const items = listarServicosParaConfiguracao([])
    expect(items).toHaveLength(11)
    for (const item of items) {
      expect(item.precoCentavos).toBe(item.chave==="desembolo"?200:item.chave==="escovacao-de-dentes"?1500:null)
      expect(item.precosPorRaca).toEqual([])
      expect(item.duracaoMinutos).toBeNull()
      expect(item.regrasPreco).toBe(item.chave==="desembolo"?"R$ 2,00 por minuto efetivamente realizado":null)
      expect(item.confirmado).toBe(false)
      expect(item.updatedAt).toBeNull()
    }
  })

  test('retorna só o item alterado, sem sobrescrever os demais', () => {
    const dados = listarServicosParaConfiguracao([{
      chave: 'banho', precoCentavos: 7500,
      precosPorRaca: [
        { raca: 'Golden Retriever', precoCentavos: 15000 },
        { raca: 'Poodle', precoCentavos: 9000 },
      ],
      duracaoMinutos: 60,
      regrasPreco: 'Preço varia por porte', observacoes: null,
      confirmado: true, updatedAt: '2026-11-02T00:00:00.000Z',
    }])
    expect(dados.find((s) => s.chave === 'banho')?.precoCentavos).toBe(7500)
    expect(dados.find((s) => s.chave === 'banho')?.precosPorRaca).toHaveLength(2)
    expect(dados.find((s) => s.chave === 'tosa-modalidade-a-definir')?.precosPorRaca).toEqual([])
    expect(dados.find((s) => s.chave === 'tosa-modalidade-a-definir')?.precoCentavos).toBeNull()
  })

  test('gera chave estável para serviços personalizados e normaliza acentos', () => {
    expect(slugServico('Banho terapêutico')).toBe('banho-terapeutico')
    expect(chaveServicoPersonalizado(' Banho Terapêutico ')).toBe('personalizado-banho-terapeutico')
    expect(chaveServicoPersonalizado('banho   TERAPÊUTICO')).toBe('personalizado-banho-terapeutico')
  })

  test('lista novos serviços persistidos sem perder os serviços padrão e os pacotes por raça', () => {
    const item = {
      chave: chaveServicoPersonalizado('Banho terapêutico'),
      nome: 'Banho terapêutico',
      precoCentavos: 12500,
      precosPorRaca: [{ raca: 'Golden Retriever', precoCentavos: 15500 }],
      duracaoMinutos: 90, regrasPreco: null, observacoes: 'Produto especial',
      confirmado: true, updatedAt: '2026-11-20T00:00:00.000Z',
    }
    const itens = listarServicosParaConfiguracao([item])
    expect(itens).toHaveLength(12)
    expect(itens[0].nome).toBe('Banho')
    expect(itens[11]).toMatchObject({
      chave: 'personalizado-banho-terapeutico',
      nome: 'Banho terapêutico',
      precoCentavos: 12500,
      duracaoMinutos: 90,
      confirmado: true,
    })
    expect(itens[11].precosPorRaca).toEqual([{ raca: 'Golden Retriever', precoCentavos: 15500 }])
    expect(itens.find(x => x.chave === 'banho')?.precoCentavos).toBeNull()
  })

  test('não mostra registro não cadastrado como serviço personalizado', () => {
    const items = listarServicosParaConfiguracao([{
      chave: 'arbitrario', nome: 'Falso serviço',
      precoCentavos: null, precosPorRaca: [],
      duracaoMinutos: null, regrasPreco: null, observacoes: null,
      confirmado: false, updatedAt: null,
    }])
    expect(items).toHaveLength(11)
  })

  test('não permite confirmar sem duração e sem regra/preço', () => {
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: null, duracaoMinutos: null, regrasPreco: null,
    })).toBe(false)
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: null, duracaoMinutos: 60, regrasPreco: null,
    })).toBe(false)
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: null, duracaoMinutos: 60, regrasPreco: '   ',
    })).toBe(false)
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: 0, duracaoMinutos: 60, regrasPreco: null,
    })).toBe(true)
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: null, duracaoMinutos: 45, regrasPreco: 'Preço por porte',
    })).toBe(true)
    expect(configuracaoPodeSerConfirmada({
      precoCentavos: null, duracaoMinutos: 45, regrasPreco: null,
      precosPorRaca: [{ raca: 'Golden Retriever', precoCentavos: 15000 }],
    })).toBe(true)
  })

  test('permite várias raças e valores, sem sobrescrever preço de referência', () => {
    const valores = precosPorRacaSchema.parse([
      { raca: 'Golden Retriever', precoCentavos: 15000 },
      { raca: 'Shih Tzu', precoCentavos: 9500 },
    ])
    expect(valores).toHaveLength(2)
    expect(valores[0].precoCentavos).toBe(15000)
    expect(valores[1].precoCentavos).toBe(9500)
  })

  test('recusa raça duplicada mesmo com diferença de acento, espaço ou caixa', () => {
    const validacao = precosPorRacaSchema.safeParse([
      { raca: 'Poodle', precoCentavos: 10000 },
      { raca: '  pOODLE  ', precoCentavos: 12000 },
    ])
    expect(validacao.success).toBe(false)
    if (!validacao.success) expect(validacao.error.issues[0]?.message).toContain('já está cadastrada')
  })

  test('recusa valores inválidos e não inventa preços para entradas ausentes', () => {
    expect(precosPorRacaSchema.safeParse([{ raca: 'Poodle', precoCentavos: -100 }]).success).toBe(false)
    expect(precosPorRacaSchema.safeParse([{ raca: '', precoCentavos: 10000 }]).success).toBe(false)
    expect(precosPorRacaSchema.safeParse([{ raca: 'Poodle', precoCentavos: 100.5 }]).success).toBe(false)
    expect(lerPrecosPorRaca(null)).toEqual([])
  })
})

describe('Catálogo por raça e porte, independentemente do horário',()=>{
 const grupos=[{porte:'mini',racas:['Chihuahua'],precoCentavos:7000,duracaoMinutos:45},{porte:'pequeno',racas:['Shih Tzu'],precoCentavos:9000,duracaoMinutos:60},{porte:'medio',racas:['Pit Bull Terrier'],precoCentavos:13000,duracaoMinutos:80},{porte:'grande',racas:['Husky Siberiano'],precoCentavos:15000,duracaoMinutos:120},{porte:'extra-grande',racas:['Bernese da Montanha'],precoCentavos:18000,duracaoMinutos:150}]
 const banho={chave:'banho',precoCentavos:99999,duracaoMinutos:5,regrasPreco:null,observacoes:null,confirmado:true,updatedAt:null,gruposPorte:grupos}
 test('preço e duração independentes para cada porte, sem usar preço de referência',()=>{
  for(const g of grupos)expect(catalogoPorRaca([banho],g.racas[0]).opcoes.find(s=>s.chave==='banho')).toMatchObject({precoCentavos:g.precoCentavos,duracaoMinutos:g.duracaoMinutos})
 })
 test('lista todos os serviços configurados para a raça sem depender da escala',()=>{
  const tosa={...banho,chave:'tosa-higienica',gruposPorte:grupos.map(g=>({...g,precoCentavos:3000}))}
  expect(catalogoPorRaca([banho,tosa],' HUSKY siberiano ').opcoes.map(s=>s.chave)).toEqual(['banho','tosa-higienica'])
  expect(catalogoPorRaca([banho,tosa],'Poodle').opcoes).toHaveLength(0)
  expect(catalogoPorRaca([banho,tosa],null).opcoes).toHaveLength(0)
 })
 test('serviços cadastrados sem confirmação e preços antigos aparecem sob consulta, não como cobrança',()=>{
  expect(catalogoPorRaca([{...banho,confirmado:false}],'Husky Siberiano').pendentes).toContainEqual({chave:'banho',nome:'Banho'})
  const legado={...banho,gruposPorte:[],precosPorRaca:[{raca:'Husky Siberiano',precoCentavos:15000}]}
  expect(catalogoPorRaca([legado],'Husky Siberiano').opcoes).toHaveLength(0)
  expect(catalogoPorRaca([legado],'Husky Siberiano').pendentes).toContainEqual({chave:'banho',nome:'Banho'})
 })
})

test('preço universal da escovação ignora raça e porte e preserva duração confirmada',()=>{
 const config={chave:'escovacao-de-dentes',precoCentavos:9900,duracaoMinutos:10,regrasPreco:null,observacoes:null,confirmado:true,updatedAt:null}
 for(const raca of [null,'Husky Siberiano','Poodle'])expect(catalogoPorRaca([config],raca).opcoes).toContainEqual({chave:'escovacao-de-dentes',nome:'Escovação de dentes',precoCentavos:1500,duracaoMinutos:10})
})
