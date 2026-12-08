import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, CalendarPlus, History, Plus } from 'lucide-react'
import EventCard from '../components/events/EventCard'
import EventFormSheet from '../components/events/EventFormSheet'
import Spinner from '../components/Spinner'
import { supabase } from '../lib/supabase'
import { groupEvents } from '../lib/events'
import { applyStatus, fetchSummaries, setRsvp } from '../lib/rsvp'
import { friendlyError } from '../lib/errors'
import { useTeamRealtime } from '../lib/useRealtime'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { EventSummary, RsvpStatus, TeamEvent } from '../lib/types'

export default function EventosPage() {
  const { team, isAdmin } = useTeam()
  const toast = useToast()
  const navigate = useNavigate()
  const [past, setPast] = useState(false)
  const [events, setEvents] = useState<TeamEvent[]>([])
  const [summaries, setSummaries] = useState<Record<string, EventSummary>>({})
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)

  const load = useCallback(async () => {
    if (!team) return
    const now = new Date().toISOString()
    let q = supabase.from('events').select('*').eq('team_id', team.id)
    q = past ? q.lt('ends_at', now).order('starts_at', { ascending: false }).limit(100) : q.gte('ends_at', now).order('starts_at', { ascending: true }).limit(200)
    const { data, error } = await q
    if (error) {
      toast(friendlyError(error), 'error')
      setLoading(false)
      return
    }
    const list = (data ?? []) as TeamEvent[]
    try {
      setSummaries(await fetchSummaries(list.map((e) => e.id)))
    } catch (e) {
      toast(friendlyError(e), 'error')
    }
    setEvents(list)
    setLoading(false)
  }, [team, past, toast])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  useTeamRealtime('events-list', team?.id, ['events', 'event_rsvps'], load)

  const groups = useMemo(() => groupEvents(events), [events])

  async function rsvp(e: TeamEvent, status: RsvpStatus | null) {
    const prev = summaries[e.id]
    if (prev) setSummaries((s) => ({ ...s, [e.id]: applyStatus(prev, prev.my_status, status) }))
    try {
      await setRsvp(e.id, status)
    } catch (err) {
      if (prev) setSummaries((s) => ({ ...s, [e.id]: prev }))
      toast(friendlyError(err), 'error')
    }
  }

  const now = Date.now()

  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold tracking-tight">{past ? 'Histórico' : 'Eventos'}</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPast((v) => !v)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition ${
              past ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-line bg-white text-neutral-700'
            }`}
          >
            {past ? <CalendarDays className="size-4" /> : <History className="size-4" />}
            {past ? 'Próximos' : 'Eventos passados'}
          </button>
          {isAdmin && (
            <button
              onClick={() => setFormOpen(true)}
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-brand px-3.5 text-sm font-semibold text-white shadow-md shadow-brand-500/30 transition hover:bg-brand-hover active:scale-95"
            >
              <Plus className="size-4" strokeWidth={3} /> Adicionar
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid place-items-center py-16 text-brand">
          <Spinner className="size-7" />
        </div>
      ) : events.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand">
            {past ? <History className="size-8" /> : <CalendarPlus className="size-8" />}
          </div>
          <h2 className="text-lg font-bold">{past ? 'Ainda sem histórico' : 'Sem eventos agendados'}</h2>
          <p className="mt-1 max-w-xs text-sm text-neutral-500">
            {past ? 'Os eventos terminados aparecem aqui.' : isAdmin ? 'Crie o primeiro treino ou jogo da equipa.' : 'Quando o treinador marcar treinos ou jogos, aparecem aqui.'}
          </p>
          {isAdmin && !past && (
            <button onClick={() => setFormOpen(true)} className="btn-primary mt-6 max-w-56">
              <Plus className="size-4" /> Adicionar evento
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.label}>
              <h2 className="mb-2 px-1 text-xs font-extrabold tracking-[0.12em] text-brand">{g.label}</h2>
              <div className="space-y-3">
                {g.items.map((e) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    summary={summaries[e.id]}
                    canRespond={isAdmin || new Date(e.ends_at).getTime() > now}
                    onOpen={() => navigate(`/eventos/${e.id}`)}
                    onRsvp={(s) => rsvp(e, s)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <EventFormSheet open={formOpen} onClose={() => setFormOpen(false)} onSaved={load} />
    </>
  )
}
