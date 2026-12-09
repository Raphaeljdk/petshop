// GET /api/auth/me - retorna dados do usuário logado (lê cookie HTTP-only)
import { authJson } from '@/lib/auth-http'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { db } from '@/lib/db'
import { ensurePortalUserSiggmaLink } from '@/lib/siggma/customer'

interface ClienteInfo {
  id: string
  nome: string
  telefone: string
  email: string | null
  cpfCnpj: string | null
  endereco: string | null
  cep: string | null
  pets?: unknown[]
}

export async function GET() {
  try {
    const user = await getUsuarioLogado(true)

    if (!user) {
      return authJson({ autenticado: false })
    }

    let resolvedSiggmaCliCod = user.siggmaCliCod
    if (user.role === 'CLIENTE' && !resolvedSiggmaCliCod && user.cliente?.id) {
      try {
        resolvedSiggmaCliCod = await ensurePortalUserSiggmaLink(user.id)
      } catch (siggmaError) {
        console.error('[auth/me] vínculo Siggma pendente:', siggmaError)
      }
    }

    // Buscar pets do cliente se for CLIENTE
    let clienteCompleto: ClienteInfo | null = null
    if (user.role === 'CLIENTE' && user.cliente) {
      const clienteComPets = await db.cliente.findUnique({
        where: { id: user.cliente.id },
        include: { pets: true },
      })
      if (clienteComPets) {
        clienteCompleto = {
          id: clienteComPets.id,
          nome: clienteComPets.nome,
          telefone: clienteComPets.telefone,
          email: clienteComPets.email,
          cpfCnpj: clienteComPets.cpfCnpj,
          endereco: clienteComPets.endereco,
          cep: clienteComPets.cep,
          pets: clienteComPets.pets,
        }
      }
    } else if (user.cliente) {
      clienteCompleto = {
        id: user.cliente.id,
        nome: user.cliente.nome,
        telefone: user.cliente.telefone,
        email: user.cliente.email,
        cpfCnpj: user.cliente.cpfCnpj,
        endereco: user.cliente.endereco,
        cep: user.cliente.cep,
      }
    }

    return authJson({
      autenticado: true,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        role: user.role,
        clienteId: user.clienteId,
        siggmaCliCod: resolvedSiggmaCliCod,
        googleVinculado: user.googleVinculado,
        cliente: clienteCompleto,
      },
      cliente: clienteCompleto,
    })
  } catch (e) {
    console.error('me erro:', e)
    return authJson({ autenticado: false })
  }
}
