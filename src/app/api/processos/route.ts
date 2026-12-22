import { semReservaPendente } from '@/lib/regras-balcao'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { emitWebSocket } from '@/lib/realtime'
import { requiresFichaAtendimento } from '@/lib/atendimento-flow'

export async function GET() {
  try {
    const usuario = await getUsuarioLogado()
    if (!usuario) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }
    if (!['ADMIN', 'KANBAN'].includes(usuario.role)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    const processos = await db.processo.findMany({
      where: semReservaPendente,
      orderBy: { createdAt: 'desc' },
      include: {
        pet: { include: { cliente: true } },
        notificacoes: true,
        ficha: { select: { checkinStatus: true, checkinSubmittedAt: true, tutorAceiteAt: true, checkoutFinalizadoAt: true } },
      },
    })

    return NextResponse.json(processos)
  } catch (e) {
    console.error('processos GET erro:', e)
    return NextResponse.json({ error: 'Erro ao listar processos' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const usuario = await getUsuarioLogado()
    if (!usuario) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }
    if (!['ADMIN', 'KANBAN'].includes(usuario.role)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    const body = await req.json()
    const { petId, servico, responsavel, anamnese, valorServico, status } = body

    if (!petId || !servico) {
      return NextResponse.json(
        { error: 'petId e servico são obrigatórios' },
        { status: 400 }
      )
    }

    if (body.balcaoId !== undefined) {
      if (usuario.role !== 'ADMIN') return NextResponse.json({error:'Acesso restrito ao administrador.'},{status:403})
      if (typeof body.balcaoId !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.balcaoId) ||
          typeof petId !== 'string' || typeof servico !== 'string' || servico.trim().length < 2 || servico.length > 140 ||
          typeof valorServico !== 'number' || !Number.isFinite(valorServico) || valorServico <= 0 || valorServico >= 1e7 ||
          Math.round(valorServico * 100)/100 !== valorServico)
        return NextResponse.json({error:'Confira o pet, serviço e valor em reais.'},{status:400})
      const pet = await db.pet.findFirst({where:{id:petId,ativo:true,cliente:{ativo:true}},select:{clienteId:true}})
      if (!pet) return NextResponse.json({error:'Pet ou tutor inativo.'},{status:409})
      const id = 'balcao-'+body.balcaoId
      const requiresFicha = requiresFichaAtendimento(servico.trim())
      const processo = await db.$transaction(async tx=>{
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`
        const anterior = await tx.processo.findUnique({where:{id}})
        if (anterior) return anterior
        return tx.processo.create({data:{
          id, petId, servico:servico.trim(), valorServico, requiresFicha, status:'novo',
          ...(requiresFicha?{ficha:{create:{petId,clienteId:pet.clienteId}}}:{})
        }})
      })
      if(processo.petId!==petId || processo.servico!==servico.trim() || processo.valorServico!==valorServico)
        return NextResponse.json({error:'Comanda já aberta com outros dados. Consulte as comandas.'},{status:409})
      return NextResponse.json({id:processo.id},{status:201})
    }
    const petExiste = await db.pet.findUnique({ where: { id: petId } })
    if (!petExiste) {
      return NextResponse.json({ error: 'Pet não encontrado' }, { status: 404 })
    }

    const requiresFicha=requiresFichaAtendimento(String(servico))
    if(requiresFicha&&status&&status!=='novo')return NextResponse.json({error:'Atendimento estético novo começa na fila de check-in para o tutor autorizar.'},{status:409})

    const processo = await db.processo.create({
      data: {
        petId,
        servico,
        requiresFicha,
        responsavel: responsavel || null,
        anamnese: anamnese || null,
        valorServico: typeof valorServico === 'number' ? valorServico : 0,
        status: status || 'novo',
      },
      include: { pet: { include: { cliente: true } } },
    })

    await emitWebSocket('processo:novo', {
      id: processo.id,
      petId: processo.petId,
      servico: processo.servico,
      petNome: processo.pet?.nome,
    })

    return NextResponse.json(processo, { status: 201 })
  } catch (e) {
    console.error('processos POST erro:', e)
    return NextResponse.json({ error: 'Erro ao criar processo' }, { status: 500 })
  }
}
