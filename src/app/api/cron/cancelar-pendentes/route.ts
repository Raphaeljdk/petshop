import { NextRequest, NextResponse } from 'next/server'
import { cancelExpiredPendingSales } from '@/lib/pending-sales'
import { db } from '@/lib/db'

import {expireUnpaidBookings} from '@/lib/booking-expiry'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

// Cancelamento diário independente. Estoque/marketplaces têm cron próprio
// para não sincronizar antes de registrar vendas nem duplicar as chamadas.
export async function GET(req: NextRequest) {
  const configured = process.env.CRON_SECRET?.trim()
  if (!configured || req.headers.get('authorization') !== 'Bearer '+configured)
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const pending = await cancelExpiredPendingSales()
  const bookings=await expireUnpaidBookings()
  const giftCutoff = new Date(Date.now()-48*60*60*1000)
  const gifts = await db.portalGiftRequest.updateMany({
    where:{status:{in:['solicitado','aguardando_pagamento']},createdAt:{lte:giftCutoff},paidAt:null,paymentReference:null,voucherCode:null,balanceCents:0},
    data:{status:'cancelado'},
  })
  return NextResponse.json({ok:true,bookings,gifts:{cancelled:gifts.count,cutoff:giftCutoff.toISOString()},pending:{
    checked:pending.checked,cancelled:pending.cancelled,
    cutoff:pending.cutoff.toISOString(),
  }})
}
