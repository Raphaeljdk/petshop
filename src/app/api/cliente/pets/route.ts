import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { experienceBody,experienceError } from '@/lib/customer-experience'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'

export async function GET() {
  try {
    const usuario = await getUsuarioLogado()
    const cliente = usuario?.cliente
    if (!usuario || !cliente) {
      return NextResponse.json(
        { error: 'Cliente não autenticado' },
        { status: 401 }
      )
    }

    const pets = await db.pet.findMany({
      where: { clienteId: cliente.id },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json(
      pets.map((pet) => ({ ...pet, origem: 'local' as const }))
    )
  } catch (e) {
    console.error('cliente/pets GET erro:', e)
    return NextResponse.json({ error: 'Erro ao listar pets' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const usuario = await getUsuarioLogado()
    const cliente = usuario?.cliente
    if (!usuario || !cliente) {
      return NextResponse.json(
        { error: 'Cliente não autenticado' },
        { status: 401 }
      )
    }

    const {nome,especie,raca,idade,peso,sexo,fotoUrl,observacoes}=z.object({
      nome:z.string().trim().min(1).max(100),especie:z.string().trim().min(1).max(50),raca:z.string().max(100).nullish(),
      idade:z.string().max(50).nullish(),peso:z.string().max(30).nullish(),sexo:z.string().max(30).nullish(),
      fotoUrl:z.string().max(400000).nullish(),observacoes:z.string().max(2000).nullish(),
    }).parse(await experienceBody(req,410000))

    if (!nome || !especie) {
      return NextResponse.json(
        { error: 'nome e especie são obrigatórios' },
        { status: 400 }
      )
    }

    const pet = await db.pet.create({
      data: {
        nome,
        especie,
        raca: raca || null,
        idade: idade || null,
        peso: peso || null,
        sexo: sexo || null,
        fotoUrl: fotoUrl || null,
        observacoes: observacoes || null,
        clienteId: cliente.id,
      },
      include: { cliente: true },
    })

    return NextResponse.json(pet, { status: 201 })
  } catch (e) {
    return experienceError(e)
  }
}
