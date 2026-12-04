import { db } from './db'
import { editor, type Edition } from './management-policy'
export async function editionView(draftId?: string, now = new Date()): Promise<Edition | null> {
  const row = draftId
    ? await db.managementEdition.findUnique({ where: { id: draftId } })
    : await db.managementEdition.findFirst({
        where: {
          publishedAt: { not: null },
          startsAt: { lte: now },
          withdrawnAt: null,
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        orderBy: [{ startsAt: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
      })
  const data = editor.safeParse(row?.content)
  return row && data.success ? { id: row.id, ...data.data } : null
}
