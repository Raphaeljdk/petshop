import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AuthError } from '@/lib/auth-http'
import { managementSummary, managementReport, crmDetail } from '@/lib/management-data'
import { writeExcel, writePdf } from '@/lib/management-export'
import { reportFilter, reports } from '@/lib/management-policy'
import { manager, privateHeaders, privateJson, managementError } from '@/lib/management-access'
export async function GET(req: NextRequest) {
  try {
    const u = await manager(),
      q = req.nextUrl.searchParams,
      f = reportFilter(q)
    if (q.has('cliente')) {
      const detail = await crmDetail(z.string().min(1).max(120).parse(q.get('cliente')))
      if (!detail) throw new AuthError('Cliente não encontrado.', 404)
      return privateJson(detail)
    }
    if (!q.has('relatorio')) {
      const [summary, channels, categories, staff, sync] = await Promise.all([
        managementSummary(f),
        db.venda.findMany({ distinct: ['canal'], select: { canal: true } }),
        db.produto.findMany({
          where: { ativo: true },
          distinct: ['categoria'],
          select: { categoria: true },
        }),
        db.profissionalAgenda.findMany({
          where: { ativo: true },
          select: { id: true, nome: true },
        }),
        db.marketplaceSyncRun.findUnique({
          where: { id: 'marketplaces' },
          select: { status: true, lastSuccessAt: true, lastBlockedListings: true },
        }),
      ])
      return privateJson({
        summary,
        channels: channels.map((c) => c.canal),
        categories: categories.map((c) => c.categoria),
        staff,
        sync,
      })
    }
    const type = z.enum(reports).parse(q.get('relatorio')),
      format = z.enum(['json', 'xlsx', 'pdf']).parse(q.get('formato') || 'json'),
      data = await managementReport(type, f)
    if (format === 'json') {
      const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .parse(q.get('pagina') || 1)
      return privateJson({
        ...data,
        total: data.rows.length,
        rows: data.rows.slice((page - 1) * 50, page * 50),
      })
    }
    if (data.rows.length > (format === 'pdf' ? 5000 : 50000))
      throw new RangeError('Reduza o período antes de exportar esse volume de registros.')
    const bytes =
      format === 'xlsx'
        ? writeExcel(data)
        : await writePdf(data, type + ' | ' + f.from + ' a ' + f.to)
    await db.managementAudit.create({
      data: {
        actor: u.id,
        action: 'exportacao',
        record: type,
        after: { from: f.from, to: f.to, format, count: data.rows.length },
      },
    })
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...privateHeaders,
        'Content-Type':
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          'attachment; filename="matilha-' + type + '-' + f.from + '.' + format + '"',
      },
    })
  } catch (e) {
    return managementError(e)
  }
}
