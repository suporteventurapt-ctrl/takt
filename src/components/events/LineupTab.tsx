import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ClipboardList, UserMinus, Wand2 } from 'lucide-react'
import Avatar from '../Avatar'
import Sheet from '../Sheet'
import Spinner from '../Spinner'
import { supabase } from '../../lib/supabase'
import { FORMATIONS, FORMATION_LIST, assignSlot, autoFill, remapFormation, shortName, type Slot } from '../../lib/formations'
import { positionLabel } from '../../lib/positions'
import { friendlyError } from '../../lib/errors'
import { useTeamRealtime } from '../../lib/useRealtime'
import { useToast } from '../../context/ToastContext'
import type { CallupStatus, Formation, LineupPosition, Member, TeamEvent } from '../../lib/types'

interface Props {
  event: TeamEvent
  members: Member[]
  isAdmin: boolean
  myId?: string
}

export default function LineupTab({ event, members, isAdmin, myId }: Props) {
  const toast = useToast()
  const [formation, setFormation] = useState<Formation>('4-3-3')
  const [positions, setPositions] = useState<LineupPosition[]>([])
  const [callups, setCallups] = useState<Record<string, CallupStatus>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState<Slot | null>(null)

  const load = useCallback(async () => {
    const [lu, cu] = await Promise.all([
      supabase.from('event_lineups').select('formation, positions').eq('event_id', event.id).maybeSingle(),
      supabase.from('event_callups').select('user_id, status').eq('event_id', event.id),
    ])
    if (lu.error) toast(friendlyError(lu.error), 'error')
    if (lu.data) {
      setFormation(lu.data.formation as Formation)
      setPositions((lu.data.positions ?? []) as LineupPosition[])
    }
    setCallups(Object.fromEntries((cu.data ?? []).map((c) => [c.user_id, c.status as CallupStatus])))
    setLoading(false)
  }, [event.id, toast])

  useEffect(() => {
    load()
  }, [load])

  useTeamRealtime('lineup', event.team_id, ['event_lineups', 'event_callups'], load)

  const byId = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members])
  const called = members.filter((m) => callups[m.user_id])
  const titulares = called.filter((m) => callups[m.user_id] === 'titular')
  const suplentes = called.filter((m) => callups[m.user_id] === 'suplente')
  const placed = new Set(positions.map((p) => p.user_id))
  const unplaced = titulares.filter((m) => !placed.has(m.user_id))

  async function save(f: Formation, pos: LineupPosition[]) {
    const prev = { f: formation, pos: positions }
    setFormation(f)
    setPositions(pos)
    setSaving(true)
    const { error } = await supabase
      .from('event_lineups')
      .upsert({ event_id: event.id, team_id: event.team_id, formation: f, positions: pos, updated_at: new Date().toISOString() }, { onConflict: 'event_id' })
    setSaving(false)
    if (error) {
      setFormation(prev.f)
      setPositions(prev.pos)
      toast(friendlyError(error), 'error')
    }
  }

  if (loading) {
    return (
      <div className="grid place-items-center py-16 text-brand">
        <Spinner className="size-7" />
      </div>
    )
  }

  if (!isAdmin && !event.callup_published_at) {
    return (
      <div className="card flex flex-col items-center px-6 py-12 text-center">
        <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand">
          <ClipboardList className="size-8" />
        </div>
        <h2 className="text-lg font-bold">Escalação por definir</h2>
        <p className="mt-1 max-w-xs text-sm text-neutral-500">O onze aparece aqui depois de o treinador publicar a convocatória.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Esquema tático */}
      <div className="flex items-center justify-between gap-2">
        {isAdmin ? (
          <div className="grid flex-1 grid-cols-4 gap-1 rounded-xl bg-neutral-100 p-1 text-sm font-bold">
            {FORMATION_LIST.map((f) => (
              <button
                key={f}
                onClick={() => f !== formation && save(f, remapFormation(positions, formation, f))}
                className={`rounded-lg py-2 tabular-nums transition ${f === formation ? 'bg-white text-brand shadow-sm' : 'text-neutral-500'}`}
              >
                {f}
              </button>
            ))}
          </div>
        ) : (
          <span className="rounded-full bg-white px-3 py-1.5 text-sm font-bold tabular-nums text-brand shadow-sm ring-1 ring-line">{formation}</span>
        )}
        {saving && <Spinner className="size-4 text-neutral-400" />}
      </div>

      {isAdmin && titulares.length === 0 && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {event.callup_published_at ? 'Não há titulares na convocatória.' : 'Publique primeiro a convocatória para poder escalar jogadores.'}
        </p>
      )}

      <Pitch
        slots={FORMATIONS[formation]}
        positions={positions}
        byId={byId}
        myId={myId}
        onSlot={isAdmin ? (s) => (titulares.length || suplentes.length ? setPicking(s) : toast('Publique primeiro a convocatória.', 'error')) : undefined}
      />

      {isAdmin && unplaced.length > 0 && (
        <section className="card p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400">Titulares por posicionar · {unplaced.length}</h3>
            <button onClick={() => save(formation, autoFill(positions, formation, titulares))} className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
              <Wand2 className="size-4" /> Preencher
            </button>
          </div>
          <PlayerChips players={unplaced} myId={myId} />
        </section>
      )}

      <section className="card p-4">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-400">Banco de suplentes · {suplentes.filter((m) => !placed.has(m.user_id)).length}</h3>
        {suplentes.filter((m) => !placed.has(m.user_id)).length ? (
          <PlayerChips players={suplentes.filter((m) => !placed.has(m.user_id))} myId={myId} />
        ) : (
          <p className="text-sm text-neutral-400">Sem suplentes convocados.</p>
        )}
      </section>

      <PlayerPicker
        slot={picking}
        current={picking ? (positions.find((p) => p.slot === picking.id)?.user_id ?? null) : null}
        titulares={titulares}
        suplentes={suplentes}
        positions={positions}
        formation={formation}
        onClose={() => setPicking(null)}
        onPick={(uid) => {
          if (picking) save(formation, assignSlot(positions, formation, picking.id, uid))
          setPicking(null)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------
// Campo 2D vertical (proporção real 68 × 105 m)
// ---------------------------------------------------------------------
function Pitch({
  slots,
  positions,
  byId,
  myId,
  onSlot,
}: {
  slots: Slot[]
  positions: LineupPosition[]
  byId: Map<string, Member>
  myId?: string
  onSlot?: (s: Slot) => void
}) {
  const bySlot = new Map(positions.map((p) => [p.slot, p.user_id]))
  return (
    <div
      className="relative mx-auto aspect-[68/105] w-full max-w-sm overflow-hidden rounded-3xl shadow-inner ring-1 ring-black/5"
      style={{ background: 'repeating-linear-gradient(to bottom, #3BA55C 0 10%, #36995A 10% 20%)' }}
    >
      <svg viewBox="0 0 68 105" className="absolute inset-0 size-full" fill="none" stroke="rgba(255,255,255,.75)" strokeWidth=".35" aria-hidden>
        <rect x="2" y="2" width="64" height="101" rx=".5" />
        <line x1="2" y1="52.5" x2="66" y2="52.5" />
        <circle cx="34" cy="52.5" r="9.15" />
        <circle cx="34" cy="52.5" r=".5" fill="rgba(255,255,255,.85)" />
        {/* área adversária (topo) */}
        <rect x="13.84" y="2" width="40.32" height="16.5" />
        <rect x="24.84" y="2" width="18.32" height="5.5" />
        <circle cx="34" cy="13" r=".45" fill="rgba(255,255,255,.85)" />
        <path d="M26.7 18.5 A9.15 9.15 0 0 0 41.3 18.5" />
        {/* a nossa área (baixo) */}
        <rect x="13.84" y="86.5" width="40.32" height="16.5" />
        <rect x="24.84" y="97.5" width="18.32" height="5.5" />
        <circle cx="34" cy="92" r=".45" fill="rgba(255,255,255,.85)" />
        <path d="M26.7 86.5 A9.15 9.15 0 0 1 41.3 86.5" />
      </svg>

      {slots.map((s) => {
        const uid = bySlot.get(s.id)
        const m = uid ? byId.get(uid) : undefined
        const me = uid === myId
        const Tag = onSlot ? 'button' : 'div'
        return (
          <Tag
            key={s.id}
            {...(onSlot ? { type: 'button' as const, onClick: () => onSlot(s) } : {})}
            className="absolute flex w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 transition active:scale-95"
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            aria-label={m ? `${s.label}: ${m.profile?.full_name ?? ''}` : `${s.label}: vaga livre`}
          >
            {m ? (
              <span
                className={`grid size-10 place-items-center rounded-full bg-brand-gradient text-sm font-extrabold tabular-nums text-white shadow-md ring-2 ${me ? 'ring-yellow-300' : 'ring-white'}`}
              >
                {m.shirt_number ?? s.label}
              </span>
            ) : (
              <span className={`grid size-10 place-items-center rounded-full bg-white/95 text-[11px] font-bold text-neutral-500 shadow ${onSlot ? 'ring-2 ring-white ring-offset-0' : ''}`}>
                {s.label}
              </span>
            )}
            <span className="max-w-full truncate rounded bg-black/35 px-1.5 text-[10px] font-semibold leading-4 text-white">{m ? shortName(m.profile?.full_name) : ' '}</span>
          </Tag>
        )
      })}
    </div>
  )
}

function PlayerChips({ players, myId }: { players: Member[]; myId?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {players.map((m) => (
        <span
          key={m.user_id}
          className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm ${m.user_id === myId ? 'border-brand-200 bg-brand-50' : 'border-line bg-white'}`}
        >
          <span className="grid size-7 place-items-center rounded-full bg-neutral-800 text-xs font-bold text-white">{m.shirt_number ?? '–'}</span>
          <span className="font-semibold">{shortName(m.profile?.full_name)}</span>
        </span>
      ))}
    </div>
  )
}

function PlayerPicker({
  slot,
  current,
  titulares,
  suplentes,
  positions,
  formation,
  onClose,
  onPick,
}: {
  slot: Slot | null
  current: string | null
  titulares: Member[]
  suplentes: Member[]
  positions: LineupPosition[]
  formation: Formation
  onClose: () => void
  onPick: (uid: string | null) => void
}) {
  const slotOf = new Map(positions.map((p) => [p.user_id, FORMATIONS[formation].find((s) => s.id === p.slot)?.label]))
  const Row = ({ m }: { m: Member }) => {
    const where = slotOf.get(m.user_id)
    const active = m.user_id === current
    return (
      <button onClick={() => onPick(m.user_id)} className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left ${active ? 'bg-brand-50' : 'active:bg-neutral-50'}`}>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">{m.shirt_number ?? '–'}</span>
        <Avatar name={m.profile?.full_name} url={m.profile?.avatar_url} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{m.profile?.full_name ?? 'Sem nome'}</span>
          <span className="block text-xs text-neutral-500">{positionLabel(m.position)}</span>
        </span>
        {active ? <Check className="size-5 text-brand" /> : where && <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-bold text-neutral-500">em {where}</span>}
      </button>
    )
  }

  return (
    <Sheet open={!!slot} onClose={onClose} title={`Escolher jogador · ${slot?.label ?? ''}`}>
      {current && (
        <button onClick={() => onPick(null)} className="btn-ghost mb-3 w-full text-red-600">
          <UserMinus className="size-4" /> Deixar vaga livre
        </button>
      )}
      {titulares.length > 0 && <p className="mb-1 px-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Titulares</p>}
      {titulares.map((m) => (
        <Row key={m.user_id} m={m} />
      ))}
      {suplentes.length > 0 && <p className="mb-1 mt-4 px-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Suplentes</p>}
      {suplentes.map((m) => (
        <Row key={m.user_id} m={m} />
      ))}
    </Sheet>
  )
}
