import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, Dumbbell, Percent, Trophy } from 'lucide-react'
import Avatar from '../components/Avatar'
import Spinner from '../components/Spinner'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { positionLabel } from '../lib/positions'
import { useTeamRealtime } from '../lib/useRealtime'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { EventType, Member } from '../lib/types'

type Period = '30d' | 'season'
type TypeFilter = 'all' | 'treino' | 'jogo'

interface Row {
  user_id: string
  eligible: number
  present: number
  absent: number
}

/** Época desportiva: 1 de agosto → 31 de julho. */
function seasonStart(now = new Date()) {
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1
  return new Date(y, 7, 1)
}

const TYPES: Record<TypeFilter, EventType[]> = {
  all: ['treino', 'jogo', 'reuniao', 'social'],
  treino: ['treino'],
  jogo: ['jogo'],
}

export default function StatsPage() {
  const { user } = useAuth()
  const { team } = useTeam()
  const toast = useToast()
  const [period, setPeriod] = useState<Period>('30d')
  const [type, setType] = useState<TypeFilter>('all')
  const [rows, setRows] = useState<Row[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [totals, setTotals] = useState({ treino: 0, jogo: 0 })
  const [loading, setLoading] = useState(true)

  const from = useMemo(() => (period === '30d' ? new Date(Date.now() - 30 * 86400_000) : seasonStart()), [period])
  const season = seasonStart()
  const seasonLabel = `${season.getFullYear()}/${String(season.getFullYear() + 1).slice(2)}`

  const load = useCallback(async () => {
    if (!team) return
    const now = new Date().toISOString()
    const [att, evs, mem] = await Promise.all([
      supabase.rpc('team_attendance', { p_team: team.id, p_from: from.toISOString(), p_types: TYPES[type] }),
      supabase.from('events').select('event_type').eq('team_id', team.id).gte('starts_at', from.toISOString()).lt('ends_at', now).in('event_type', ['treino', 'jogo']),
      supabase.from('team_members').select('team_id, user_id, role, position, shirt_number, joined_at, profile:profiles(id, full_name, avatar_url)').eq('team_id', team.id),
    ])
    const err = att.error ?? evs.error ?? mem.error
    if (err) toast(friendlyError(err), 'error')
    setRows((att.data ?? []) as Row[])
    const list = (evs.data ?? []) as { event_type: EventType }[]
    setTotals({ treino: list.filter((e) => e.event_type === 'treino').length, jogo: list.filter((e) => e.event_type === 'jogo').length })
    setMembers((mem.data ?? []) as unknown as Member[])
    setLoading(false)
  }, [team, from, type, toast])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  useTeamRealtime('stats', team?.id, ['event_rsvps', 'events'], load)

  const ranking = useMemo(() => {
    const byId = new Map(members.map((m) => [m.user_id, m]))
    return rows
      .filter((r) => byId.has(r.user_id))
      .map((r) => ({ ...r, member: byId.get(r.user_id)!, rate: r.eligible ? r.present / r.eligible : -1 }))
      .sort((a, b) => b.rate - a.rate || b.present - a.present || (a.member.profile?.full_name ?? '').localeCompare(b.member.profile?.full_name ?? ''))
  }, [rows, members])

  const avg = useMemo(() => {
    const e = rows.reduce((s, r) => s + r.eligible, 0)
    const p = rows.reduce((s, r) => s + r.present, 0)
    return e ? Math.round((p / e) * 100) : null
  }, [rows])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Stats</h1>

      {/* Filtros */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-white p-1 text-sm font-semibold">
          {(
            [
              ['30d', 'Últimos 30 dias'],
              ['season', `Temporada ${seasonLabel}`],
            ] as [Period, string][]
          ).map(([id, label]) => (
            <button key={id} onClick={() => setPeriod(id)} className={`rounded-lg py-2 transition ${period === id ? 'bg-brand text-white shadow-sm' : 'text-neutral-500'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {(
            [
              ['all', 'Todos'],
              ['treino', 'Treinos'],
              ['jogo', 'Jogos'],
            ] as [TypeFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setType(id)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition ${type === id ? 'bg-neutral-900 text-white' : 'border border-line bg-white text-neutral-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-3 gap-2">
        <SummaryCard icon={Dumbbell} label="Treinos" value={loading ? '–' : totals.treino} />
        <SummaryCard icon={Trophy} label="Jogos" value={loading ? '–' : totals.jogo} />
        <SummaryCard icon={Percent} label="Presença média" value={loading || avg === null ? '–' : `${avg}%`} accent />
      </div>

      {/* Assiduidade */}
      <section className="card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-400">Assiduidade por jogador</h2>
        {loading ? (
          <div className="grid place-items-center py-10 text-brand">
            <Spinner className="size-6" />
          </div>
        ) : ranking.every((r) => r.eligible === 0) ? (
          <div className="flex flex-col items-center py-8 text-center">
            <BarChart3 className="mb-2 size-8 text-neutral-300" />
            <p className="text-sm text-neutral-500">Ainda não há eventos terminados neste período.</p>
          </div>
        ) : (
          <ul className="space-y-3.5">
            {ranking.map((r, i) => {
              const pct = r.rate < 0 ? 0 : Math.round(r.rate * 100)
              const me = r.user_id === user?.id
              return (
                <li key={r.user_id} className={me ? '-mx-2 rounded-xl bg-brand-50 px-2 py-1.5' : ''}>
                  <div className="flex items-center gap-3">
                    <span className="w-5 text-right text-xs font-bold tabular-nums text-neutral-400">{r.eligible ? i + 1 : '–'}</span>
                    <Avatar name={r.member.profile?.full_name} url={r.member.profile?.avatar_url} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold">
                          {r.member.profile?.full_name ?? 'Sem nome'}
                          {me && <span className="ml-1 font-normal text-brand">(eu)</span>}
                        </p>
                        <p className="shrink-0 text-sm font-extrabold tabular-nums">{r.eligible ? `${pct}%` : '—'}</p>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-neutral-100">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: '#E11D38' }} />
                      </div>
                      <p className="mt-1 text-[11px] text-neutral-500">
                        {r.eligible ? `${r.present}/${r.eligible} presenças · ${r.absent} ausências` : 'Sem eventos desde que entrou'} · {positionLabel(r.member.position)}
                      </p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <p className="px-1 text-xs text-neutral-400">Conta apenas eventos já terminados, a partir da data em que cada jogador entrou na equipa.</p>
    </div>
  )
}

function SummaryCard({ icon: Icon, label, value, accent }: { icon: typeof Trophy; label: string; value: string | number; accent?: boolean }) {
  return (
    <div className={`rounded-[1.25rem] p-3 ${accent ? 'bg-brand-gradient text-white shadow-md shadow-brand-500/25' : 'card'}`}>
      <Icon className={`size-4 ${accent ? 'text-white/80' : 'text-brand'}`} />
      <p className="mt-2 text-2xl font-extrabold tabular-nums leading-none">{value}</p>
      <p className={`mt-1 text-[11px] font-semibold ${accent ? 'text-white/85' : 'text-neutral-500'}`}>{label}</p>
    </div>
  )
}
