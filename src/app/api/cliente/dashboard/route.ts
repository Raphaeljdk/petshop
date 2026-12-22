import { semReservaPendente } from '@/lib/regras-balcao'
// GET /api/cliente/dashboard - dados agregados para a tela inicial do cliente
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { legacyProducts } from '@/lib/product-compat'
import { officialStockFromSources } from '@/lib/product-stock'
import { resumirPlanoDeCuidados } from '@/lib/portal-care-plan-summary'

export async function GET() {
  try {
    const usuario = await getUsuarioLogado()
    const cliente = usuario?.cliente
    if (!usuario || !cliente) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const cadastro = await db.cliente.findUnique({ where: { id: cliente.id }, select: { numeroCliente: true } })
    const [profiles, avisos] = await Promise.all([
      db.customerPetProfile.findMany({where:{clienteId:cliente.id,photo:{not:null}},select:{petKey:true,photo:true}}),
      db.portalMessageDelivery.findMany({where:{clienteId:cliente.id,channel:'app',status:'enviado'},select:{id:true,text:true,sentAt:true},orderBy:{createdAt:'desc'},take:5}),
    ])
    const photos=new Map(profiles.map(row=>[row.petKey,row.photo]))
    let petsResumo: Array<{
      id: string
      nome: string
      especie: string
      raca: string | null
      fotoUrl: string | null
      ultimoProcesso: {
        status: string
        servico: string
        createdAt: string
      } | null
    }> = []
    let processosAtivos = 0

      const pets = await db.pet.findMany({
        where: { clienteId: cliente.id },
        include: {
          processos: { where:semReservaPendente, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      })

      const petIds = pets.map((pet) => pet.id)
      processosAtivos = await db.processo.count({
        where: {
          petId: { in: petIds },
          ...semReservaPendente, status: { in: ['novo', 'em_andamento'] },
        },
      })

      petsResumo = pets.map((pet) => ({
        id: pet.id,
        nome: pet.nome,
        especie: pet.especie,
        raca: pet.raca,
        fotoUrl: photos.get(pet.id) || pet.fotoUrl,
        ultimoProcesso: pet.processos[0]
          ? {
              status: pet.processos[0].status,
              servico: pet.processos[0].servico,
              createdAt: pet.processos[0].createdAt.toISOString(),
            }
          : null,
      }))
    const agora = new Date()
    const proximosAgendamentos = await db.agendamento.findMany({
      where: {
        clienteId: cliente.id,
        ...semReservaPendente, dataHora: { gte: agora },
        status: { in: ['agendado', 'confirmado'] },
      },
      include: {
        pet: {
          select: { id: true, nome: true, especie: true, fotoUrl: true },
        },
      },
      orderBy: { dataHora: 'asc' },
      take: 3,
    })

    const ultimasCompras = await db.venda.findMany({
      where: { clienteId: cliente.id },
      include: {
        itens: {
          include: {
            produto: { select: { nome: true, imageUrl: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 3,
    })

    const todasVendas = await db.venda.findMany({
      where: {
        clienteId: cliente.id,
        status: { in: ['concluida', 'paga', 'enviada'] },
      },
      select: { total: true },
    })
    const totalGasto = todasVendas.reduce((acc, venda) => acc + venda.total, 0)

    let produtosDestaque
    try {
      const candidatos = await db.produto.findMany({
        where: { ativo: true },
        take: 20,
        orderBy: { createdAt: 'desc' },
      })

      produtosDestaque = candidatos
        .map((produto) => ({
          ...produto,
          estoque: produto.estoqueIlimitado
            ? produto.estoque
            : officialStockFromSources(produto),
        }))
        .filter((produto) => produto.estoqueIlimitado || produto.estoque > 0)
        .slice(0, 4)
        .map(({ id, nome, preco, precoPromo, imageUrl, categoria }) => ({
          id,
          nome,
          preco,
          precoPromo,
          imageUrl,
          categoria,
        }))
    } catch (schemaError) {
      console.warn(
        '[cliente/dashboard] schema novo ainda não aplicado; usando destaques compatíveis:',
        schemaError instanceof Error ? schemaError.message : schemaError
      )
      produtosDestaque = (await legacyProducts({
        onlyActive: true,
        onlyAvailable: true,
      }))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 4)
        .map(({ id, nome, preco, precoPromo, imageUrl, categoria }) => ({
          id,
          nome,
          preco,
          precoPromo,
          imageUrl,
          categoria,
        }))
    }

    // Somente planos com aprovação/pagamento registrado aparecem como comprados.
    const pedidosDePlanos = await db.portalCarePlanRequest.findMany({
      where: {
        clienteId: cliente.id,
        approvedAt: { not: null },
        status: { in: ['ativo', 'cancelado'] },
      },
      select: {
        id: true, petKey: true, status: true, sessionsUsed: true,
        startsAt: true, expiresAt: true, cancelAtPeriodEnd: true,
        plan: { select: { title: true, description: true, sessions: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    })
    const meusPlanos = pedidosDePlanos.map((pedido) => ({
      id: pedido.id,
      titulo: pedido.plan.title,
      descricao: pedido.plan.description,
      petNome: petsResumo.find((pet) => pet.id === pedido.petKey)?.nome || 'Pet vinculado',
      startsAt: pedido.startsAt,
      expiresAt: pedido.expiresAt,
      cancelAtPeriodEnd: pedido.cancelAtPeriodEnd,
      ...resumirPlanoDeCuidados(pedido, agora),
    }))

    return NextResponse.json({
      cliente: {
        numeroCliente: cadastro?.numeroCliente ?? null,
        nome: cliente.nome,
        telefone: cliente.telefone,
        email: cliente.email,
        cep: cliente.cep,
      },
      zettaLinked: false,
      stats: {
        totalPets: petsResumo.length,
        totalAgendamentos: proximosAgendamentos.length,
        totalCompras: todasVendas.length,
        totalGasto,
        processosAtivos,
      },
      avisos,
      pets: petsResumo,
      proximosAgendamentos,
      ultimasCompras: ultimasCompras.map((venda) => ({
        id: venda.id,
        total: venda.total,
        status: venda.status,
        createdAt: venda.createdAt,
        itens: venda.itens.map((item) => ({
          quantidade: item.quantidade,
          nome: item.produto?.nome || '',
          imageUrl: item.produto?.imageUrl,
        })),
      })),
      produtosDestaque,
      meusPlanos,
    })
  } catch (e) {
    console.error('cliente dashboard erro:', e)
    return NextResponse.json({ error: 'Erro ao carregar dashboard' }, { status: 500 })
  }
}
