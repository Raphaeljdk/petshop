import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { assertSameOrigin } from '@/lib/auth-http'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-helpers'
import { experienceBody, experienceError } from '@/lib/customer-experience'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getUsuarioLogado()
    if (!user?.cliente)
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    const { id } = await params
    const data = z
      .object({
        nome: z.string().trim().min(1).max(100),
        especie: z.string().trim().min(1).max(50),
        raca: z.string().max(100).nullable(),
        idade: z.string().max(50).nullable(),
        sexo: z.string().trim().max(30).nullable().optional(),
        peso: z.string().max(30).nullable(),
      })
      .strict()
      .parse(await experienceBody(req))
    const result = await db.pet.updateMany({
      where: { id, clienteId: user.cliente.id },
      data,
    })
    if (!result.count)
      return NextResponse.json({ error: 'Pet não encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return experienceError(error)
  }
}

export async function DELETE(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try {
  assertSameOrigin(req)
  const user=await getUsuarioLogado()
  if(!user?.cliente)return NextResponse.json({error:'Não autenticado'},{status:401})
  const {id}=await params
  const {motivo}=z.object({motivo:z.string().trim().min(1).max(500)}).strict().parse(await experienceBody(req))
  const result=await db.pet.updateMany({where:{id,clienteId:user.cliente.id,ativo:true},data:{ativo:false,motivoRemocao:motivo,removidoEm:new Date()}})
  return NextResponse.json(result.count?{ok:true}:{error:'Pet não encontrado'},{status:result.count?200:404})
 } catch(error){return experienceError(error)}
}
