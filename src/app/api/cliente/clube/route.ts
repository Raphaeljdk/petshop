import { NextRequest, NextResponse } from 'next/server'
import { getClienteLogado } from '@/lib/auth-helpers'
import { assertSameOrigin } from '@/lib/auth-http'
import { db } from '@/lib/db'
import { experienceError } from '@/lib/customer-experience'
import { lockClub, syncClub } from '@/lib/club-ledger'
import { readWallet } from '@/lib/club-wallet'

async function wallet(req?: NextRequest) {
  try {
    if (req) assertSameOrigin(req)
    const customer = await getClienteLogado()
    if (!customer)
      return NextResponse.json(
        { error: 'Entre na sua conta.' },
        { status: 401 },
      )
    const result = await db.$transaction(
      async (tx) => {
        if (req) {
          await lockClub(tx, customer.id)
          await syncClub(tx, customer.id)
        }
        return readWallet(tx, customer.id)
      },
      { timeout: 20000 },
    )
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    return experienceError(error)
  }
}
export function GET() {
  return wallet()
}
export function POST(req: NextRequest) {
  return wallet(req)
}
