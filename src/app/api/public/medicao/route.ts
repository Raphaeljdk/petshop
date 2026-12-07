import { NextRequest } from 'next/server'
import { z } from 'zod'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { experienceBody, experienceError } from '@/lib/customer-experience'
import { privateJson } from '@/lib/management-access'
import { limitAuthAttempts } from '@/lib/auth-http'
import { diaSaoPaulo } from '@/lib/agenda-servicos-dia'
import { bannerIds, bannerSteps } from '@/lib/carousel-policy'
const bannerInput = z.object({
  event:z.literal('carrossel'), consent:z.literal(true), session:z.string().uuid(),
  banner:z.enum(bannerIds), step:z.enum(bannerSteps),
}).strict()
const visitInput = z
  .object({
    session: z.string().uuid(),
    event: z.enum(['visita', 'purchase', 'schedule']),
    consent: z.literal(true),
    campaign: z
      .string()
      .regex(/^[\w-]{1,100}$/)
      .nullable(),
  })
  .strict()
export async function POST(req: NextRequest) {
  try {
    if (process.env.MATILHA_METRICAS_AUTORIZADAS !== 'true') return privateJson({ enabled: false })
    const data = z.union([visitInput, bannerInput]).parse(await experienceBody(req)),
      now = new Date(),
      day = diaSaoPaulo(now)
    const address =
      req.headers.get('x-vercel-forwarded-for')?.split(',')[0] ||
      req.headers.get('x-real-ip') ||
      'local'
    const limited = await limitAuthAttempts('metricas-' + day, address, 240, 10)
    if (limited) return limited
    const id = createHash('sha256')
      .update(day + ':' + data.session)
      .digest('hex')
    if (data.event === 'carrossel') {
      await db.carouselSignal.createMany({
        data: [{ sessionDay:id, day:new Date(day + 'T00:00:00-03:00'), banner:data.banner, step:data.step }],
        skipDuplicates:true,
      })
      return privateJson({saved:true})
    }
    const campaign =
      (data.campaign &&
        (
          await db.managementEdition.findFirst({
            where: {
              id: data.campaign,
              publishedAt: { not: null },
              withdrawnAt: null,
              startsAt: { lte: now },
              OR: [{ endsAt: null }, { endsAt: { gt: now } }],
            },
            select: { id: true },
          })
        )?.id) ||
      null
    const flags =
      data.event === 'purchase'
        ? { purchase: true }
        : data.event === 'schedule'
          ? { booking: true }
          : {}
    await db.managementVisit.upsert({
      where: { id },
      create: { id, day: new Date(day + 'T00:00:00-03:00'), campaign, ...flags },
      update: flags,
    })
    return privateJson({ saved: true })
  } catch (e) {
    return experienceError(e)
  }
}
