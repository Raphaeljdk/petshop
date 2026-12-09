import { createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { cookies } from 'next/headers'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'

const DEV_SECRET = 'matilha-prado-secret-apenas-desenvolvimento'

function bootstrapDerivedSecret(): string | null {
  const bootstrap = process.env.ADMIN_BOOTSTRAP_CODE?.trim() || ''
  if (!/^[a-f0-9]{64}$/i.test(bootstrap)) return null
  return createHash('sha256').update('matilha-prado:jwt:' + bootstrap.toLowerCase()).digest('hex')
}

function getSecret(): string {
  const configured = process.env.NEXTAUTH_SECRET?.trim() || ''
  if (configured.length >= 32) return configured

  const derived = bootstrapDerivedSecret()
  if (derived) return derived

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Configure NEXTAUTH_SECRET ou ADMIN_BOOTSTRAP_CODE com segurança em produção')
  }
  return DEV_SECRET
}
export function assertAuthConfigured(): void { getSecret() }
// Utilizado apenas no servidor para assinar estados temporários de OAuth.
export function getOAuthCookieSecret(): string { return getSecret() }

export const COOKIE_NAME = 'matilha_token'
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 7 // 7 dias em segundos

export interface TokenPayload {
  userId: string
  email: string
  nome: string
  role: 'ADMIN' | 'CLIENTE' | 'KANBAN' | 'CONTADOR'
  clienteId?: string | null
}

export interface UsuarioLogado {
  id: string
  nome: string
  email: string
  role: 'ADMIN' | 'CLIENTE' | 'KANBAN' | 'CONTADOR'
  clienteId: string | null
  siggmaCliCod: number | null
  googleVinculado: boolean
  cliente: {
    id: string
    nome: string
    telefone: string
    cpfCnpj: string | null
    email: string | null
    endereco: string | null
    cep: string | null
    pets?: any[]
  } | null
}

export async function criarToken(user: {
  id: string
  nome: string
  email: string
  role: string
  clienteId?: string | null
}, lembrar = false): Promise<string> {
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    nome: user.nome,
    role: user.role as 'ADMIN' | 'CLIENTE' | 'KANBAN' | 'CONTADOR',
    clienteId: user.clienteId ?? null,
  }
  return jwt.sign(payload, getSecret(), { expiresIn: lembrar ? '7d' : '12h', algorithm: 'HS256' })
}

export async function setCookieAuth(token: string, lembrar = false): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(lembrar ? { maxAge: COOKIE_MAX_AGE } : {}),
  })
}

export async function removerCookieAuth(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
}

export async function getUsuarioLogado(permitirContador = false): Promise<UsuarioLogado | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(COOKIE_NAME)?.value
    if (!token) return null

    const decoded = jwt.verify(token, getSecret(), { algorithms: ['HS256'] }) as TokenPayload
    if (!decoded || !decoded.userId) return null

    // Não selecione automaticamente todas as colunas de User.
    // Campos de integração opcionais podem existir no Prisma antes da migração do banco.
    const user = await db.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        nome: true,
        email: true,
        role: true,
        clienteId: true,
        siggmaCliCod: true,
        googleSub: true,
        ativo: true,
        cliente: {
          select: {
            id: true,
            nome: true,
            telefone: true,
            cpfCnpj: true,
            email: true,
            endereco: true,
            cep: true,
            pets: true,
          },
        },
      },
    })

    if (!user || !user.ativo || !['ADMIN', 'CLIENTE', 'KANBAN', 'CONTADOR'].includes(user.role)) return null

    if (user.role === 'CONTADOR' && !permitirContador) return null

    return {
      id: user.id,
      nome: user.nome,
      email: user.email,
      role: user.role as 'ADMIN' | 'CLIENTE' | 'KANBAN' | 'CONTADOR',
      clienteId: user.clienteId,
      siggmaCliCod: user.siggmaCliCod,
      googleVinculado: Boolean(user.googleSub),
      cliente: user.cliente
        ? {
            id: user.cliente.id,
            nome: user.cliente.nome,
            telefone: user.cliente.telefone,
            cpfCnpj: user.cliente.cpfCnpj,
            email: user.cliente.email,
            endereco: user.cliente.endereco,
            cep: user.cliente.cep,
            pets: user.cliente.pets,
          }
        : null,
    }
  } catch (e) {
    console.error('getUsuarioLogado erro:', e)
    return null
  }
}

export async function getClienteLogado(): Promise<{
  id: string
  nome: string
  telefone: string
  cpfCnpj: string | null
  email: string | null
  endereco: string | null
  cep: string | null
  pets: any[]
} | null> {
  const usuario = await getUsuarioLogado()
  if (!usuario || !usuario.cliente) return null
  return {
    id: usuario.cliente.id,
    nome: usuario.cliente.nome,
    telefone: usuario.cliente.telefone,
    cpfCnpj: usuario.cliente.cpfCnpj,
    email: usuario.cliente.email,
    endereco: usuario.cliente.endereco,
    cep: usuario.cliente.cep,
    pets: usuario.cliente.pets || [],
  }
}

export async function isAdmin(): Promise<boolean> {
  const usuario = await getUsuarioLogado()
  return usuario?.role === 'ADMIN'
}

export { bcrypt }
