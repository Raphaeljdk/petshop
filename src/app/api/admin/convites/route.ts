import { createHash, randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUsuarioLogado } from '@/lib/auth-cookies'
import { invitationHash, invitationRole, roleForTeamInvitation } from '@/lib/operational-access'
import { invitationMailConfig } from '@/lib/client-invitations'
import { emailSchema, fieldErrors } from '@/lib/auth-validation'
import { AuthError, assertSameOrigin, authFailure, authJson, authReady, limitAuthAttempts, readAuthBody } from '@/lib/auth-http'

const inviteSchema = z.object({ email: emailSchema, perfil: z.enum(['equipe', 'administrador', 'contador']).default('equipe'), enviarEmail: z.boolean().default(false) }).strict()
const invitationFields = { tokenHash: true, createdById: true, id: true, email: true, expiresAt: true, usedAt: true, revokedAt: true, createdAt: true } as const

function publicInvitation<T extends { email: string; tokenHash: string; createdById: string | null; usedAt: Date | null }>(item: T) {
  const { tokenHash, createdById, ...publicItem } = item
  return { ...publicItem, role: invitationRole(item.email, tokenHash, Boolean(createdById && !item.usedAt)) }
}

async function requireAdmin() {
  authReady()
  const user = await getUsuarioLogado()
  if (!user) throw new AuthError('Entre na sua conta para continuar.', 401)
  if (user.role !== 'ADMIN') throw new AuthError('Acesso permitido apenas à administração.', 403)
  return user
}

export async function GET() {
  try {
    await requireAdmin()
    const invitations = await db.adminInvitation.findMany({ select: invitationFields, orderBy: { createdAt: 'desc' }, take: 50 })
    return authJson({ success: true, invitations: invitations.map(publicInvitation), emailConfigured: invitationMailConfig(process.env.RESEND_FROM_EMAIL).configured })
  } catch (error) { return authFailure(error) }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req)
    const admin = await requireAdmin()
    const parsed = inviteSchema.safeParse(await readAuthBody(req))
    if (!parsed.success) return authJson({ success: false, error: 'Informe um e-mail válido.', fields: fieldErrors(parsed.error) }, 400)
    const limited = await limitAuthAttempts('invite', admin.id, 20, 60)
    if (limited) return limited
    const { email, perfil, enviarEmail } = parsed.data
    if (perfil === 'administrador' && roleForTeamInvitation(email) === 'KANBAN') {
      throw new AuthError('Este e-mail é reservado ao acesso operacional. Selecione Equipe / funcionário.', 400)
    }
    if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new AuthError('Este e-mail já possui uma conta. A pessoa deve entrar com a conta existente ou recuperar a senha.', 409)
    }
    const code = randomBytes(32).toString('hex')
    const invitation = await db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'team-invitation:'+email}))`
      if (await tx.user.findUnique({ where: { email }, select: { id: true } }))
        throw new AuthError('Este e-mail já possui uma conta.', 409)
      await tx.adminInvitation.updateMany({ where: { email, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } })
      const invitation=await tx.adminInvitation.create({
        data: { email, tokenHash: invitationHash(perfil, createHash('sha256').update(code).digest('hex')), expiresAt: new Date(Date.now() + 48 * 60 * 60_000), createdById: admin.id },
        select: invitationFields,
      })
      await tx.managementAudit.create({data:{actor:admin.id,action:'convidar_administrador',record:invitation.id,after:{role:invitationRole(email, invitation.tokenHash)}}})
      return invitation
    })
    // O código é exibido uma única vez. Só envia quando o administrador solicita.
    const config = invitationMailConfig(process.env.RESEND_FROM_EMAIL)
    let emailStatus: 'nao_solicitado' | 'manual' | 'aceito' | 'nao_confirmado' = 'nao_solicitado'
    if (enviarEmail) {
      emailStatus = 'manual'
      if (config.configured) {
        const link = config.origin + '/ativar-equipe#' + new URLSearchParams({ email, convite: code }).toString()
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json', 'Idempotency-Key': 'team-invitation-' + invitation.id },
            body: JSON.stringify({ from: config.from, to: [email], subject: 'Seu convite de acesso à Matilha Prado', text: 'Você recebeu um convite de acesso à Matilha Prado. Abra o link individual e defina sua senha:\n' + link + '\n\nVálido por 48 horas, uso único. Não compartilhe o link.', ...(config.replyTo ? { reply_to: config.replyTo } : {}) }),
            signal: AbortSignal.timeout(10_000),
          })
          const data = await res.json().catch(() => null)
          emailStatus = res.ok && typeof data?.id === 'string' ? 'aceito' : 'nao_confirmado'
        } catch { emailStatus = 'nao_confirmado' }
      }
    }
    return authJson({ success: true, invitation: publicInvitation(invitation), code, emailStatus }, 201)
  } catch (error) { return authFailure(error) }
}

export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req)
    const admin=await requireAdmin()
    const id = req.nextUrl.searchParams.get('id')
    if (!id || id.length > 100) throw new AuthError('Convite inválido.')
    await db.$transaction(async tx=>{
    const result = await tx.adminInvitation.updateMany({
      where: { id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    })
    if (!result.count) throw new AuthError('O convite não está mais ativo.', 409)
    await tx.managementAudit.create({data:{actor:admin.id,record:id,action:'revogar_convite',after:{active:false}}})
    })
    return authJson({ success: true })
  } catch (error) { return authFailure(error) }
}
