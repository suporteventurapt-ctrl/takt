import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, Clock, EyeOff, Lock, MapPin, Minus, Pencil, Repeat, Trash2, Users, X } from 'lucide-react'
import Avatar from '../components/Avatar'
import Spinner from '../components/Spinner'
import CountBadges from '../components/events/CountBadges'
import RsvpButtons from '../components/events/RsvpButtons'
import EventFormSheet from '../components/events/EventFormSheet'
import ScopeSheet, { type Scope } from '../components/events/ScopeSheet'
import CallupTab from '../components/events/CallupTab'
import LineupTab from '../components/events/LineupTab'
import { supabase } from '../lib/supabase'
import { RECURRENCE_LABEL, eventTypeMeta, fullDate, timeRange } from '../lib/events'
import { fetchSummaries, setRsvp } from '../lib/rsvp'
import { positionLabel } from '../lib/positions'
import { friendlyError } from '../lib/errors'
import { useTeamRealtime } from '../lib/useRealtime'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { EventSummary, Member, RsvpStatus, TeamEvent } from '../lib/types'

export default function EventDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { team, isAdmin } = useTeam()
  const toast = useToast()
  const navigate = useNavigate()

  const [event, setEvent] = useState<TeamEvent | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [statuses, setStatuses] = useState<Record<string, RsvpStatus | null>>({})
  const [summary, setSummary] = useState<EventSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [params, setParams] = useSearchParams()

  const load = useCallback(async () => {
    if (!id || !team) return
    const [ev, mem, rs, sm] = await Promise.all([
      supabase.from('events').select('*').eq('id', id).eq('team_id', team.id).maybeSingle(),
      supabase.from('team_members').select('team_id, user_id, role, position, shirt_number, joined_at, profile:profiles(id, full_name, avatar_url)').eq('team_id', team.id),
      supabase.from('event_rsvps').select('user_id, status').eq('event_id', id),
      fetchSummaries([id]).catch(() => ({}) as Record<string, EventSummary>),
    ])
    if (ev.error) toast(friendlyError(ev.error), 'error')
    setEvent((ev.data as TeamEvent) ?? null)
    setMembers((mem.data ?? []) as unknown as Member[])
    setStatuses(Object.fromEntries((rs.data ?? []).map((r) => [r.user_id, r.status as RsvpStatus | null])))
    setSummary(sm[id] ?? null)
    setLoading(false)
  }, [id, team, toast])

  useEffect(() => {
    load()
  }, [load])

  useTeamRealtime('event-detail', team?.id, ['events', 'event_rsvps'], load)

  const canSeeList = isAdmin || (event ? !event.hide_attendance_for_players : false)

  const lists = useMemo(() => {
    const byName = (a: Member, b: Member) => (a.profile?.full_name ?? '').localeCompare(b.profile?.full_name ?? '')
    const sorted = [...members].sort(byName)
    return {
      present: sorted.filter((m) => statuses[m.user_id] === 'present'),
      absent: sorted.filter((m) => statuses[m.user_id] === 'absent'),
      none: sorted.filter((m) => !statuses[m.user_id]),
    }
  }, [members, statuses])

  // Com lista visível, os contadores saem dela (atualizam logo); senão, do resumo do servidor.
  const counts = canSeeList
    ? { present: lists.present.length, absent: lists.absent.length, none: lists.none.length }
    : { present: summary?.present ?? 0, absent: summary?.absent ?? 0, none: summary?.no_response ?? 0 }

  async function change(userId: string, status: RsvpStatus | null) {
    if (!event) return
    const prev = statuses[userId] ?? null
    const prevSummary = summary
    setBusy(userId)
    setStatuses((s) => ({ ...s, [userId]: status }))
    if (!canSeeList && summary && userId === user?.id) {
      const d = (st: RsvpStatus | null, k: RsvpStatus | null) => (st === k ? 1 : 0)
      setSummary({
        ...summary,
        present: summary.present - d(prev, 'present') + d(status, 'present'),
        absent: summary.absent - d(prev, 'absent') + d(status, 'absent'),
        no_response: summary.no_response - d(prev, null) + d(status, null),
        my_status: status,
      })
    }
    try {
      await setRsvp(event.id, status, userId === user?.id ? undefined : userId)
    } catch (err) {
      setStatuses((s) => ({ ...s, [userId]: prev }))
      setSummary(prevSummary)
      toast(friendlyError(err), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function doDelete(scope: Scope) {
    if (!event) return
    setAskDelete(false)
    const { data, error } = await supabase.rpc('delete_event', { p_event: event.id, p_scope: scope })
    if (error) return toast(friendlyError(error), 'error')
    toast(Number(data) > 1 ? `${data} sessões apagadas.` : 'Evento apagado.')
    navigate('/eventos', { replace: true })
  }

  function onDeleteClick() {
    if (!event) return
    if (event.recurrence_group_id) setAskDelete(true)
    else if (confirm('Apagar este evento? As respostas também serão apagadas.')) doDelete('single')
  }

  if (loading) {
    return (
      <div className="grid place-items-center py-20 text-brand">
        <Spinner className="size-7" />
      </div>
    )
  }

  if (!event) {
    return (
      <div className="card px-6 py-12 text-center">
        <p className="font-bold">Evento não encontrado</p>
        <p className="mt-1 text-sm text-neutral-500">Pode ter sido apagado.</p>
        <button onClick={() => navigate('/eventos')} className="btn-ghost mt-5">
          Voltar aos eventos
        </button>
      </div>
    )
  }

  const meta = eventTypeMeta(event.event_type)
  const Icon = meta.icon
  const ended = new Date(event.ends_at).getTime() < Date.now()
  const myStatus = user ? (statuses[user.id] ?? null) : null
  const full = event.max_participants != null && counts.present >= event.max_participants
  const isGame = event.event_type === 'jogo'
  const tab = isGame ? (params.get('tab') ?? 'detalhes') : 'detalhes'
  const TABS = [
    { id: 'detalhes', label: 'Detalhes' },
    { id: 'convocacao', label: 'Convocação' },
    { id: 'escalacao', label: 'Escalação' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="grid size-10 place-items-center rounded-full border border-line bg-white" aria-label="Voltar">
          <ArrowLeft className="size-5" />
        </button>
        {isAdmin && (
          <div className="flex gap-2">
            <button onClick={() => setEditOpen(true)} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-semibold">
              <Pencil className="size-4" /> Editar
            </button>
            <button onClick={onDeleteClick} className="grid size-10 place-items-center rounded-xl border border-line bg-white text-red-600" aria-label="Apagar">
              <Trash2 className="size-4" />
            </button>
          </div>
        )}
      </div>

      {isGame && (
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-white p-1 text-sm font-semibold">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams(t.id === 'detalhes' ? {} : { tab: t.id }, { replace: true })}
              className={`rounded-lg py-2 transition ${tab === t.id ? 'bg-brand text-white shadow-sm' : 'text-neutral-500'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'convocacao' && (
        <CallupTab event={event} members={members} rsvps={statuses} isAdmin={isAdmin} myId={user?.id} onPublished={load} />
      )}
      {tab === 'escalacao' && <LineupTab event={event} members={members} isAdmin={isAdmin} myId={user?.id} />}

      {tab === 'detalhes' && (
      <>
      {/* Info */}
      <section className="card p-5">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${meta.color}`}>
          <Icon className="size-3.5" /> {meta.label}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight">{event.title}</h1>

        <div className="mt-4 space-y-2 text-sm text-neutral-700">
          <p className="flex items-start gap-2.5">
            <Clock className="mt-0.5 size-4 shrink-0 text-brand" />
            <span>
              {fullDate(event.starts_at)}
              <br />
              <span className="text-neutral-500">{timeRange(event)}</span>
            </span>
          </p>
          {event.location && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-2.5 underline-offset-2 hover:underline"
            >
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand" /> {event.location}
            </a>
          )}
          {event.recurrence_group_id && (
            <p className="flex items-center gap-2.5">
              <Repeat className="size-4 shrink-0 text-brand" /> {RECURRENCE_LABEL[event.recurrence_rule]}
            </p>
          )}
          {event.max_participants != null && (
            <p className="flex items-center gap-2.5">
              <Users className="size-4 shrink-0 text-brand" /> {counts.present}/{event.max_participants} vagas preenchidas
            </p>
          )}
        </div>

        {event.description && <p className="mt-4 whitespace-pre-line border-t border-line pt-4 text-sm leading-relaxed text-neutral-600">{event.description}</p>}
      </section>

      {/* A minha resposta */}
      <section className="card p-4">
        <p className="mb-3 text-sm font-semibold text-neutral-600">{ended ? 'Evento terminado' : 'Vai estar presente?'}</p>
        <RsvpButtons size="lg" status={myStatus} onChange={(s) => user && change(user.id, s)} disabled={(ended && !isAdmin) || busy === user?.id} full={full} />
      </section>

      {/* Presenças */}
      <section className="card p-4">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-bold">Presenças</h2>
          <CountBadges present={counts.present} absent={counts.absent} noResponse={counts.none} />
        </div>
        {isAdmin && event.hide_attendance_for_players && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <EyeOff className="size-3.5" /> Lista oculta para os jogadores.
          </p>
        )}

        {!canSeeList ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-surface p-4 text-sm text-neutral-500">
            <Lock className="size-5 shrink-0 text-neutral-400" />O treinador ocultou a lista de presenças deste evento.
          </div>
        ) : (
          <div className="mt-3 space-y-5">
            <AttendanceGroup title="Presentes" color="#22C55E" members={lists.present} />
            <AttendanceGroup title="Ausentes" color="#F59E0B" members={lists.absent} />
            <AttendanceGroup title="Sem resposta" color="#9CA3AF" members={lists.none} />
          </div>
        )}
      </section>

      </>
      )}

      <EventFormSheet open={editOpen} event={event} onClose={() => setEditOpen(false)} onSaved={load} />
      <ScopeSheet open={askDelete} action="delete" onPick={doDelete} onClose={() => setAskDelete(false)} />
    </div>
  )

  function AttendanceGroup({ title, color, members: list }: { title: string; color: string; members: Member[] }) {
    if (!list.length) return null
    return (
      <div>
        <h3 className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />
          {title} · {list.length}
        </h3>
        <ul className="divide-y divide-line">
          {list.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.profile?.full_name} url={m.profile?.avatar_url} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {m.profile?.full_name ?? 'Sem nome'}
                  {m.user_id === user?.id && <span className="ml-1 font-normal text-neutral-400">(eu)</span>}
                </p>
                <p className="text-xs text-neutral-500">
                  {m.shirt_number != null && `#${m.shirt_number} · `}
                  {positionLabel(m.position)}
                </p>
              </div>
              {isAdmin && <AdminControl status={statuses[m.user_id] ?? null} busy={busy === m.user_id} onChange={(s) => change(m.user_id, s)} />}
            </li>
          ))}
        </ul>
      </div>
    )
  }
}

function AdminControl({ status, busy, onChange }: { status: RsvpStatus | null; busy: boolean; onChange: (s: RsvpStatus | null) => void }) {
  const opts = [
    { value: 'present' as const, icon: Check, on: 'bg-[#22C55E] text-white', label: 'Marcar presente' },
    { value: 'absent' as const, icon: X, on: 'bg-[#F59E0B] text-white', label: 'Marcar ausente' },
    { value: null, icon: Minus, on: 'bg-[#9CA3AF] text-white', label: 'Sem resposta' },
  ]
  return (
    <div className={`flex rounded-lg border border-line p-0.5 ${busy ? 'opacity-50' : ''}`}>
      {opts.map(({ value, icon: I, on, label }) => (
        <button
          key={String(value)}
          type="button"
          disabled={busy}
          aria-label={label}
          aria-pressed={status === value}
          onClick={() => status !== value && onChange(value)}
          className={`grid size-7 place-items-center rounded-md transition ${status === value ? on : 'text-neutral-400'}`}
        >
          <I className="size-3.5" strokeWidth={3} />
        </button>
      ))}
    </div>
  )
}
