import { NextResponse } from 'next/server'
import { getUsuarioLogado } from './auth-helpers'
import { AuthError } from './auth-http'
import { experienceError } from './customer-experience'
export const privateHeaders = { 'Cache-Control': 'private, no-store' }
export const privateJson = (v: unknown) => NextResponse.json(v, { headers: privateHeaders })
export async function manager() {
  const u = await getUsuarioLogado()
  if (u?.role !== 'ADMIN') throw new AuthError('Acesso restrito à gestão.', 403)
  return u
}
export function managementError(e: unknown) {
  return e instanceof RangeError
    ? NextResponse.json({ error: e.message }, { status: 400, headers: privateHeaders })
    : experienceError(e)
}
