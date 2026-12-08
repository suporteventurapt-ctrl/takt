import { CalendarDays, Dumbbell, PartyPopper, Trophy, type LucideIcon } from 'lucide-react'
import type { EventType, RecurrenceRule, TeamEvent } from './types'

export const EVENT_TYPES: { value: EventType; label: string; icon: LucideIcon; color: string }[] = [
  { value: 'treino', label: 'Treino', icon: Dumbbell, color: 'text-sky-600 bg-sky-50' },
  { value: 'jogo', label: 'Jogo', icon: Trophy, color: 'text-brand bg-brand-50' },
  { value: 'reuniao', label: 'Reunião', icon: CalendarDays, color: 'text-violet-600 bg-violet-50' },
  { value: 'social', label: 'Social', icon: PartyPopper, color: 'text-amber-600 bg-amber-50' },
]
export const eventTypeMeta = (t: EventType) => EVENT_TYPES.find((x) => x.value === t) ?? EVENT_TYPES[0]

export const RECURRENCE_LABEL: Record<RecurrenceRule, string> = {
  none: 'Não se repete',
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
}

export const MAX_SESSIONS = 52

// ---------- Formatação (pt-PT, fuso local) ----------
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-PT', opts)
const fTime = fmt({ hour: '2-digit', minute: '2-digit' })
const fWeekday = fmt({ weekday: 'long' })
const fMonthShort = fmt({ month: 'short' })
const fMonthLong = fmt({ month: 'long' })
const fFull = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const timeLabel = (iso: string) => fTime.format(new Date(iso))
export const timeRange = (e: Pick<TeamEvent, 'starts_at' | 'ends_at'>) => `${timeLabel(e.starts_at)} – ${timeLabel(e.ends_at)}`
export const weekdayLabel = (iso: string) => cap(fWeekday.format(new Date(iso)))
export const monthShort = (iso: string) => fMonthShort.format(new Date(iso)).replace('.', '').toUpperCase()
export const fullDate = (iso: string) => cap(fFull.format(new Date(iso)))

// ---------- Agrupamento: HOJE / ESTA SEMANA / MÊS ----------
export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}
function startOfWeek(d: Date) {
  const s = startOfDay(d)
  const dow = (s.getDay() + 6) % 7 // segunda = 0
  s.setDate(s.getDate() - dow)
  return s
}

export function groupLabel(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const day = startOfDay(d).getTime()
  if (day === startOfDay(now).getTime()) return 'HOJE'
  const week = startOfWeek(now)
  const nextWeek = new Date(week)
  nextWeek.setDate(week.getDate() + 7)
  if (day >= week.getTime() && day < nextWeek.getTime()) return 'ESTA SEMANA'
  const month = fMonthLong.format(d).toUpperCase()
  return d.getFullYear() === now.getFullYear() ? month : `${month} ${d.getFullYear()}`
}

export function groupEvents(events: TeamEvent[]) {
  const now = new Date()
  const groups: { label: string; items: TeamEvent[] }[] = []
  for (const e of events) {
    const label = groupLabel(e.starts_at, now)
    const last = groups[groups.length - 1]
    if (last?.label === label) last.items.push(e)
    else groups.push({ label, items: [e] })
  }
  return groups
}

// ---------- Inputs de data/hora <-> ISO ----------
const pad = (n: number) => String(n).padStart(2, '0')
export const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time}`)

// ---------- Recorrência ----------
export type RecurrenceEnd = { kind: 'until'; date: string } | { kind: 'weeks'; weeks: number }

/** Datas de início de cada sessão (no fuso local, seguro face à hora de verão). */
export function recurrenceStarts(first: Date, rule: RecurrenceRule, end: RecurrenceEnd): Date[] {
  if (rule === 'none') return [first]
  const step = rule === 'weekly' ? 7 : 14
  const limit =
    end.kind === 'until'
      ? new Date(`${end.date}T23:59:59`)
      : (() => {
          const l = new Date(first)
          l.setDate(l.getDate() + Math.max(1, end.weeks) * 7)
          return new Date(l.getTime() - 1)
        })()

  const out: Date[] = []
  const cur = new Date(first)
  while (cur <= limit && out.length < MAX_SESSIONS) {
    out.push(new Date(cur))
    cur.setDate(cur.getDate() + step)
  }
  return out
}
