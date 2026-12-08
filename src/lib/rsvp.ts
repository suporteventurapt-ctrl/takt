import { supabase } from './supabase'
import type { EventSummary, RsvpStatus } from './types'

export async function setRsvp(eventId: string, status: RsvpStatus | null, userId?: string) {
  const { error } = await supabase.rpc('set_rsvp', { p_event: eventId, p_status: status, p_user: userId ?? null })
  if (error) throw error
}

/** Ajusta os contadores localmente (UI otimista). */
export function applyStatus(s: EventSummary, from: RsvpStatus | null, to: RsvpStatus | null, mine = true): EventSummary {
  const next = { ...s }
  const bump = (st: RsvpStatus | null, d: number) => {
    if (st === 'present') next.present += d
    else if (st === 'absent') next.absent += d
    else next.no_response += d
  }
  bump(from, -1)
  bump(to, +1)
  if (mine) next.my_status = to
  return next
}

export async function fetchSummaries(ids: string[]) {
  if (!ids.length) return {} as Record<string, EventSummary>
  const { data, error } = await supabase.rpc('event_summary', { p_event_ids: ids })
  if (error) throw error
  return Object.fromEntries(((data ?? []) as EventSummary[]).map((s) => [s.event_id, s]))
}
