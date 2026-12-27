import type { AdminAlert } from './admin-requests'

/** Initial backlog belongs in the central list, not a burst of pop-ups at login. */
export function isNewAdminAlert(previous: AdminAlert[] | null, current: AdminAlert): boolean {
  if (!previous || !current.count || !current.newestId) return false
  const before = previous.find(item => item.tab === current.tab)
  return Boolean(before && (
    current.count > before.count ||
    (current.count === before.count && current.newestId !== before.newestId)
  ))
}
