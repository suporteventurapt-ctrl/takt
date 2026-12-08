import type { Formation, LineupPosition, Member, Position } from './types'

export interface Slot {
  id: string
  label: string // sigla PT-PT mostrada no círculo vazio
  role: Position // usada no preenchimento automático
  x: number // % da largura
  y: number // % da altura (0 = baliza adversária)
}

const GK: Slot = { id: 'gk', label: 'GR', role: 'guarda_redes', x: 50, y: 90 }
const BACK4: Slot[] = [
  { id: 'lb', label: 'DE', role: 'defesa', x: 14, y: 71 },
  { id: 'lcb', label: 'DC', role: 'defesa', x: 37, y: 75 },
  { id: 'rcb', label: 'DC', role: 'defesa', x: 63, y: 75 },
  { id: 'rb', label: 'DD', role: 'defesa', x: 86, y: 71 },
]

export const FORMATIONS: Record<Formation, Slot[]> = {
  '4-3-3': [
    GK,
    ...BACK4,
    { id: 'lcm', label: 'MC', role: 'medio', x: 26, y: 51 },
    { id: 'cm', label: 'MDC', role: 'medio', x: 50, y: 56 },
    { id: 'rcm', label: 'MC', role: 'medio', x: 74, y: 51 },
    { id: 'lw', label: 'EE', role: 'avancado', x: 17, y: 25 },
    { id: 'st', label: 'PL', role: 'avancado', x: 50, y: 18 },
    { id: 'rw', label: 'ED', role: 'avancado', x: 83, y: 25 },
  ],
  '4-4-2': [
    GK,
    ...BACK4,
    { id: 'lm', label: 'ME', role: 'medio', x: 14, y: 46 },
    { id: 'lcm', label: 'MC', role: 'medio', x: 38, y: 51 },
    { id: 'rcm', label: 'MC', role: 'medio', x: 62, y: 51 },
    { id: 'rm', label: 'MD', role: 'medio', x: 86, y: 46 },
    { id: 'ls', label: 'PL', role: 'avancado', x: 36, y: 21 },
    { id: 'rs', label: 'PL', role: 'avancado', x: 64, y: 21 },
  ],
  '3-5-2': [
    GK,
    { id: 'lcb', label: 'DC', role: 'defesa', x: 25, y: 74 },
    { id: 'cb', label: 'DC', role: 'defesa', x: 50, y: 77 },
    { id: 'rcb', label: 'DC', role: 'defesa', x: 75, y: 74 },
    { id: 'lwb', label: 'AE', role: 'defesa', x: 11, y: 46 },
    { id: 'lcm', label: 'MC', role: 'medio', x: 32, y: 51 },
    { id: 'cdm', label: 'MDC', role: 'medio', x: 50, y: 58 },
    { id: 'rcm', label: 'MC', role: 'medio', x: 68, y: 51 },
    { id: 'rwb', label: 'AD', role: 'defesa', x: 89, y: 46 },
    { id: 'ls', label: 'PL', role: 'avancado', x: 36, y: 21 },
    { id: 'rs', label: 'PL', role: 'avancado', x: 64, y: 21 },
  ],
  '4-2-3-1': [
    GK,
    ...BACK4,
    { id: 'ldm', label: 'MDC', role: 'medio', x: 36, y: 57 },
    { id: 'rdm', label: 'MDC', role: 'medio', x: 64, y: 57 },
    { id: 'lam', label: 'EE', role: 'medio', x: 17, y: 36 },
    { id: 'cam', label: 'MO', role: 'medio', x: 50, y: 39 },
    { id: 'ram', label: 'ED', role: 'medio', x: 83, y: 36 },
    { id: 'st', label: 'PL', role: 'avancado', x: 50, y: 17 },
  ],
}

export const FORMATION_LIST = Object.keys(FORMATIONS) as Formation[]

const toPos = (slot: Slot, user_id: string): LineupPosition => ({ slot: slot.id, user_id, x: slot.x, y: slot.y })

/** Ao mudar de esquema, mantém os jogadores pela ordem das vagas (GR fica GR). */
export function remapFormation(positions: LineupPosition[], from: Formation, to: Formation): LineupPosition[] {
  const byOld = new Map(positions.map((p) => [p.slot, p.user_id]))
  const ordered = FORMATIONS[from].map((s) => byOld.get(s.id) ?? null)
  return FORMATIONS[to].flatMap((s, i) => (ordered[i] ? [toPos(s, ordered[i]!)] : []))
}

/** Coloca `userId` em `slotId` (troca com quem lá estava, se vier de outra vaga). */
export function assignSlot(positions: LineupPosition[], formation: Formation, slotId: string, userId: string | null): LineupPosition[] {
  const slots = FORMATIONS[formation]
  const target = slots.find((s) => s.id === slotId)!
  const current = positions.find((p) => p.slot === slotId)?.user_id ?? null
  const fromSlot = userId ? positions.find((p) => p.user_id === userId)?.slot : undefined

  let next = positions.filter((p) => p.slot !== slotId && p.user_id !== userId)
  if (userId) next.push(toPos(target, userId))
  if (fromSlot && current && fromSlot !== slotId) {
    next = next.filter((p) => p.slot !== fromSlot)
    next.push(toPos(slots.find((s) => s.id === fromSlot)!, current))
  }
  return next
}

/** Preenche as vagas livres com titulares por posicionar, preferindo a posição natural. */
export function autoFill(positions: LineupPosition[], formation: Formation, titulares: Member[]): LineupPosition[] {
  const placed = new Set(positions.map((p) => p.user_id))
  const pool = titulares.filter((m) => !placed.has(m.user_id))
  const next = [...positions]
  const free = FORMATIONS[formation].filter((s) => !positions.some((p) => p.slot === s.id))

  for (const pass of [true, false]) {
    for (const slot of free) {
      if (next.some((p) => p.slot === slot.id)) continue
      const i = pool.findIndex((m) => (pass ? m.position === slot.role : true))
      if (i >= 0) {
        next.push(toPos(slot, pool[i].user_id))
        pool.splice(i, 1)
      }
    }
  }
  return next
}

export function shortName(full?: string | null) {
  if (!full) return '—'
  const parts = full.trim().split(/\s+/)
  return parts.length > 1 ? parts[parts.length - 1] : parts[0]
}
