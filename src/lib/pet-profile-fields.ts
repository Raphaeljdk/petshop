export const careFields = { behavior: 'Comportamento', allergies: 'Alergias informadas pelo tutor', restrictions: 'Restrições e cuidados', preferences: 'Preferências de produtos' } as const
export type CareDetails = Partial<Record<keyof typeof careFields, string>>
export function careDetails(value: unknown): CareDetails {
  if (!value || typeof value !== 'object') return {}
  return Object.fromEntries(Object.keys(careFields).flatMap(key => {
    const v = (value as Record<string, unknown>)[key]
    return typeof v === 'string' && v.trim() ? [[key, v.trim().slice(0, 500)]] : []
  }))
}
