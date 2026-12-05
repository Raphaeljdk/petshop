import { NextRequest } from 'next/server'
import { z } from 'zod'
import { privateJson } from '@/lib/management-access'
import { experienceError, experienceBody } from '@/lib/customer-experience'
import { portalCliente } from '@/lib/portal-care'
import { marketingEnabled } from '@/lib/marketing-campaigns'
import { db } from '@/lib/db'
export async function POST(req: NextRequest) {
  try {
    const { clienteId } = await portalCliente(),
      { count } = z
        .object({ count: z.number().int().min(0).max(10000) })
        .strict()
        .parse(await experienceBody(req))
    if (marketingEnabled())
      await db.$transaction(async (tx) => {
        const consent = await tx.portalClientPreferences.findUnique({ where: { clienteId } })
        if (!count || (!consent?.marketingEmail && !consent?.marketingWhatsapp)) {
          await tx.managementCartSignal.deleteMany({ where: { clienteId } })
          return
        }
        await tx.managementCartSignal.upsert({
          where: { clienteId },
          create: { clienteId, itemCount: count },
          update: { itemCount: count },
        })
      })
    return privateJson({ saved: true })
  } catch (e) {
    return experienceError(e)
  }
}
