import { CATALOGO_ESTETICO_MATILHA } from '@/lib/catalogo-servicos-matilha'
import { situacaoEmissao } from '@/lib/nfe-real-prontidao'
import { NextRequest, NextResponse } from 'next/server'
import { configSchema, erroConfigEmitente } from '@/lib/fiscal-emitente'
import {apuracaoParaRegime} from '@/lib/fiscal-apuracao-simples'
import { avaliarProntidaoNfeProducao } from '@/lib/fiscal-prontidao-producao'
import { db } from '@/lib/db'
import type { Prisma } from '@prisma/client'
import { candidatosFiscal as candidatos, semEmissaoFiscal as semEmissao, vendasPagasFiscal as vendasPagas } from '@/lib/fiscal-fila'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { assertSameOrigin } from '@/lib/auth-http'

import { intervaloFiscal, periodoFiscal } from '@/lib/fiscal-periodo'

export const dynamic = 'force-dynamic'

async function authorize() {
  const user = await getUsuarioLogado()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  if (user.role !== 'ADMIN') return NextResponse.json({ error: 'Acesso exclusivo da administração.' }, { status: 403 })
  return null
}


export async function GET(req: NextRequest) {
  const denied = await authorize()
  if (denied) return denied
  try {
    const intervalo = intervaloFiscal(periodoFiscal(req.nextUrl.searchParams.get('periodo')||'todas'))
    const filtro = req.nextUrl.searchParams.get('filtro') || 'pendentes'
    const canal = req.nextUrl.searchParams.get('canal')
    const busca = (req.nextUrl.searchParams.get('busca') || '').trim().slice(0, 120)
    const pagina = Math.max(1, Math.min(10000, Number.parseInt(req.nextUrl.searchParams.get('pagina') || '1', 10) || 1))
    const porPagina = 50
    const marketplaces = ['amazon', 'mercadolivre', 'mercado_livre']
    const periodoWhere: Prisma.VendaWhereInput = intervalo ? { createdAt: intervalo } : {}
    const where: Prisma.VendaWhereInput = { AND: [
      ...(intervalo ? [{ createdAt: intervalo }] : []),
      filtro === 'historico' ? {notaFiscal:{is:{OR:[{status:{not:'rascunho'}},{chaveAcesso:{not:null}},{numero:{not:null}},{emissorDocumentoId:{not:null}}]}}} :
      filtro === 'emitidas' ? { notaFiscal: { is: { status: 'autorizada' } } } :
      filtro === 'conciliacao' ? { OR: [
        { AND: [vendasPagas, semEmissao, { canal: { in: marketplaces } }] },
        { notaFiscal: { isNot: null }, NOT: [{ notaFiscal: { is: { status: 'autorizada' } } }, semEmissao] },
      ] } :
      filtro === 'servicos' ? {AND:[vendasPagas,semEmissao,{total:{gt:0},itens:{none:{}},OR:[{comandaProcessoId:{not:null}},{bookingPagamento:{isNot:null}},{comandaExtra:{isNot:null}}]}]} :
      filtro === 'pagamento' ? { status: 'pendente' } :
      candidatos,
      ...(canal && canal !== 'todos' ? [{ canal: canal === 'mercadolivre' ? { in: ['mercadolivre','mercado_livre'] } : canal }] : []),
      ...(busca ? [{ OR: [
        { id: { contains: busca, mode: 'insensitive' as const } },
        { marketplaceOrderId: { contains: busca, mode: 'insensitive' as const } },
        { marketplaceBuyerName: { contains: busca, mode: 'insensitive' as const } },
        { cliente: { is: { nome: { contains: busca, mode: 'insensitive' as const } } } },
        { notaFiscal: { is: { chaveAcesso: { contains: busca } } } },
        ...(/^\d{1,9}$/.test(busca)?[{notaFiscal:{is:{numero:Number(busca)}}}]:[]),
      ] }] : []),
    ] }
    const [config, notas, vendas, produtosAtivos, produtosSemClassificacao, totalVendas, gruposPendentes, autorizadasTotal] = await Promise.all([
      db.configuracaoFiscal.findUnique({ where: { id: 'matilha-prado' } }),
      db.notaFiscal.findMany({
        orderBy: { createdAt: 'desc' },
        take: 150,
        select: {
          id: true, vendaId: true, modelo: true, status: true, numero: true,
          serie: true, chaveAcesso: true, protocolo: true, danfeUrl: true,
          emissor: true, emissorDocumentoId: true, emissaoSolicitadaEm: true, consultadaEm: true,
          erro: true, autorizadaEm: true, canceladaEm: true, createdAt: true,
        },
      }),
      db.venda.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * porPagina, take: porPagina,
        select: {
          id: true, total: true, canal: true, status: true, comandaProcessoId:true, posPagamentoId:true,
          marketplaceOrderId: true, marketplaceBuyerName: true, mercadoPagoStatus: true,
          createdAt: true, observacoes:true, bookingPagamento:{select:{sinalCentavos:true,processo:{select:{id:true}}}},
          cliente: { select: { nome: true, cpfCnpj: true } },
          notaFiscal: { select: { id: true, status: true, numero: true, serie:true, modelo:true, chaveAcesso: true, emissor: true, autorizadaEm:true, protocolo:true } },
        },
      }),
      db.produto.count({where:{ativo:true}}),
      db.produto.count({where:{ativo:true, OR:[
        {ncm:null},{ncm:''},{cfop:null},{cfop:''},
        {unidadeFiscal:null},{unidadeFiscal:''},
        {csosn:null},{csosn:''},{pisCst:null},{pisCst:''},{cofinsCst:null},{cofinsCst:''},{gtinFiscal:null},{gtinFiscal:''},
      ]}}),
      db.venda.count({ where }),
      db.venda.groupBy({ by: ['canal'], where: { AND: [candidatos, periodoWhere] }, _count: { _all: true } }),
      db.notaFiscal.count({ where: { status:'autorizada', venda: { is: periodoWhere } } }),
    ])
    const configsServico=await db.servicoEsteticoConfig.findMany({select:{chave:true,nome:true}})
    const servicosFiscais=[...CATALOGO_ESTETICO_MATILHA,...configsServico.filter(c=>c.nome&&!CATALOGO_ESTETICO_MATILHA.some(s=>s.chave===c.chave)).map(c=>({chave:c.chave,nome:c.nome!}))]
    const prontidaoNfeProducao = avaliarProntidaoNfeProducao({
      empresa:config,operacional:await situacaoEmissao(config),
      certificadoRegistrado:!!(process.env.SEFAZ_NFE_A1_PFX_BASE64?.trim() && process.env.SEFAZ_NFE_A1_SENHA),
      produtosAtivos,produtosSemClassificacao,
    })
    return NextResponse.json({
      config, notas, vendas, servicosFiscais, prontidaoNfeProducao, totalVendas, pagina, porPagina,
      pendenciasPorCanal: gruposPendentes.map(g=>({canal:g.canal,total:g._count._all})), autorizadasTotal,
      emissaoConfigurada: prontidaoNfeProducao.emissaoRealHabilitada,
      emissaoMercadoLivreHabilitada: process.env.MERCADO_LIVRE_NFE_EMISSAO_HABILITADA === 'true',
      emissaoAviso: 'Consulta de notas pelo Faturador Mercado Livre disponível. Solicitações reais exigem liberação operacional específica. Confira a liberação da série 2 no painel do emitente.',
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('fiscal GET', error)
    return NextResponse.json({ error: 'Não foi possível carregar os dados fiscais.' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const denied = await authorize()
  if (denied) return denied
  try {
    assertSameOrigin(req)
    const body = configSchema.safeParse(await req.json())
    if (!body.success) return NextResponse.json({ error: erroConfigEmitente(body.error) }, { status: 400 })
    const data = body.data
    if(data.apuracaoTributaria!==apuracaoParaRegime(data.regimeTributario))
      return NextResponse.json({error:'A apuração do Simples Nacional deve ocorrer pelo PGDAS-D/DAS. Não configurar impostos diretos ou rateio na NF-e.'},{status:400})
    const cnpj = data.cnpj?.replace(/\D/g, '') || null
    const cep = data.cep?.replace(/\D/g, '') || null
    const uf = data.uf?.trim().toUpperCase() || null
    const municipio = data.codigoMunicipio?.replace(/\D/g, '') || null
    if (cnpj && cnpj.length !== 14) return NextResponse.json({ error: 'CNPJ deve ter 14 dígitos.' }, { status: 400 })
    if (cep && cep.length !== 8) return NextResponse.json({ error: 'CEP deve ter 8 dígitos.' }, { status: 400 })
    if (uf && !/^[A-Z]{2}$/.test(uf)) return NextResponse.json({ error: 'UF deve ter duas letras.' }, { status: 400 })
    if (municipio && municipio.length !== 7) return NextResponse.json({ error: 'Código IBGE do município deve ter 7 dígitos.' }, { status: 400 })
    const payload = {
      ...data, cnpj, cep, uf, codigoMunicipio: municipio,
      inscricaoEstadual: data.inscricaoEstadual?.trim() || null,
    }
    const config = await db.configuracaoFiscal.upsert({
      where: { id: 'matilha-prado' }, create: { id: 'matilha-prado', ...payload }, update: payload,
    })
    return NextResponse.json({ config })
  } catch (error) {
    console.error('fiscal PUT', error)
    return NextResponse.json({ error: 'Não foi possível salvar a configuração fiscal.' }, { status: 500 })
  }
}
