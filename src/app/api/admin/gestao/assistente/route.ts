import { manager, privateJson, managementError } from '@/lib/management-access'
import { db } from '@/lib/db'
export async function GET() {
  try {
    await manager()
    const month = new Date().toISOString().slice(0, 7)
    const usage = await db.assistantUsage.findUnique({ where: { month } })
    return privateJson({
      month,
      usage,
      monthlyBudgetCents: Number(process.env.MATILHA_AI_BUDGET_CENTS) || 0,
      enabled: process.env.MATILHA_AI_APPROVED === 'true',
      whatsapp: process.env.MATILHA_HUSKY_WHATSAPP_APPROVED === 'true',
    })
  } catch (e) {
    return managementError(e)
  }
}
