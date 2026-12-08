import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { EyeOff, Repeat } from 'lucide-react'
import Sheet from '../Sheet'
import Spinner from '../Spinner'
import ScopeSheet, { type Scope } from './ScopeSheet'
import { supabase } from '../../lib/supabase'
import { friendlyError } from '../../lib/errors'
import {
  EVENT_TYPES,
  MAX_SESSIONS,
  RECURRENCE_LABEL,
  eventTypeMeta,
  fromInputs,
  recurrenceStarts,
  toDateInput,
  toTimeInput,
  type RecurrenceEnd,
} from '../../lib/events'
import { useTeam } from '../../context/TeamContext'
import { useToast } from '../../context/ToastContext'
import type { EventType, RecurrenceRule, TeamEvent } from '../../lib/types'

interface Props {
  open: boolean
  event?: TeamEvent | null // presente = edição
  onClose: () => void
  onSaved: () => void
}

export default function EventFormSheet({ open, event, onClose, onSaved }: Props) {
  const { team } = useTeam()
  const toast = useToast()
  const editing = !!event

  const [type, setType] = useState<EventType>('treino')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [start, setStart] = useState('19:00')
  const [end, setEnd] = useState('20:30')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [max, setMax] = useState('')
  const [hide, setHide] = useState(false)
  const [rule, setRule] = useState<RecurrenceRule>('none')
  const [endKind, setEndKind] = useState<'until' | 'weeks'>('weeks')
  const [until, setUntil] = useState('')
  const [weeks, setWeeks] = useState('8')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askScope, setAskScope] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setAskScope(false)
    if (event) {
      const s = new Date(event.starts_at)
      setType(event.event_type)
      setTitle(event.title)
      setDate(toDateInput(s))
      setStart(toTimeInput(s))
      setEnd(toTimeInput(new Date(event.ends_at)))
      setLocation(event.location ?? '')
      setDescription(event.description ?? '')
      setMax(event.max_participants?.toString() ?? '')
      setHide(event.hide_attendance_for_players)
      setRule(event.recurrence_rule)
    } else {
      const today = toDateInput(new Date())
      setType('treino')
      setTitle('')
      setDate(today)
      setStart('19:00')
      setEnd('20:30')
      setLocation('')
      setDescription('')
      setMax('')
      setHide(false)
      setRule('none')
      setEndKind('weeks')
      setWeeks('8')
      const u = new Date()
      u.setMonth(u.getMonth() + 2)
      setUntil(toDateInput(u))
    }
  }, [open, event])

  const recurrenceEnd: RecurrenceEnd = endKind === 'until' ? { kind: 'until', date: until } : { kind: 'weeks', weeks: Number(weeks) || 0 }

  const sessions = useMemo(() => {
    if (editing || !date || !start) return []
    const first = fromInputs(date, start)
    if (isNaN(first.getTime())) return []
    return recurrenceStarts(first, rule, recurrenceEnd)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, date, start, rule, endKind, until, weeks])

  function validate(): string | null {
    if (!date || !start || !end) return 'Indique a data e as horas.'
    const s = fromInputs(date, start)
    const e = fromInputs(date, end)
    if (e <= s) return 'A hora de fim deve ser depois do início.'
    if (max && (!Number.isInteger(Number(max)) || Number(max) < 1)) return 'O limite de participantes deve ser um número positivo.'
    if (!editing && rule !== 'none') {
      if (endKind === 'until' && (!until || until < date)) return 'A data limite deve ser depois da primeira sessão.'
      if (endKind === 'weeks' && !(Number(weeks) >= 1 && Number(weeks) <= 104)) return 'Indique entre 1 e 104 semanas.'
      if (sessions.length === 0) return 'A recorrência não gera nenhuma sessão.'
    }
    return null
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    const err = validate()
    if (err) return setError(err)
    setError(null)
    if (editing && event!.recurrence_group_id) return setAskScope(true)
    await save('single')
  }

  async function save(scope: Scope) {
    if (!team) return
    setAskScope(false)
    setSaving(true)
    const finalTitle = title.trim() || eventTypeMeta(type).label
    const s = fromInputs(date, start)
    const e = fromInputs(date, end)
    const maxN = max ? Number(max) : null

    try {
      if (editing) {
        const { error } = await supabase.rpc('update_event', {
          p_event: event!.id,
          p_scope: scope,
          p_title: finalTitle,
          p_event_type: type,
          p_starts_at: s.toISOString(),
          p_ends_at: e.toISOString(),
          p_location: location,
          p_description: description,
          p_max_participants: maxN,
          p_hide_attendance: hide,
        })
        if (error) throw error
        toast(scope === 'following' ? 'Sessões atualizadas.' : 'Evento atualizado.')
      } else {
        const duration = e.getTime() - s.getTime()
        const groupId = rule === 'none' ? null : crypto.randomUUID()
        const rows = sessions.map((d) => ({
          team_id: team.id,
          title: finalTitle,
          event_type: type,
          starts_at: d.toISOString(),
          ends_at: new Date(d.getTime() + duration).toISOString(),
          location: location.trim() || null,
          description: description.trim() || null,
          max_participants: maxN,
          hide_attendance_for_players: hide,
          recurrence_group_id: groupId,
          recurrence_rule: rule,
        }))
        const { error } = await supabase.from('events').insert(rows)
        if (error) throw error
        toast(rows.length > 1 ? `${rows.length} sessões criadas.` : 'Evento criado.')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Sheet open={open} onClose={onClose} title={editing ? 'Editar evento' : 'Novo evento'}>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {EVENT_TYPES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setType(value)}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                  type === value ? 'bg-brand-gradient border-transparent text-white shadow-md shadow-brand-500/25' : 'border-line bg-white text-neutral-600'
                }`}
              >
                <Icon className="size-5" />
                {label}
              </button>
            ))}
          </div>

          <Label text="Título">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={eventTypeMeta(type).label} maxLength={80} />
          </Label>

          <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
            <Label text="Data">
              <input className="input px-3" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </Label>
            <Label text="Início">
              <input className="input px-3" type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
            </Label>
            <Label text="Fim">
              <input className="input px-3" type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </Label>
          </div>

          <Label text="Local">
            <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Ex.: Campo Municipal" maxLength={160} />
          </Label>

          <Label text="Descrição">
            <textarea className="input min-h-20 resize-none" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} placeholder="Notas, equipamento, ponto de encontro…" />
          </Label>

          <Label text="Limite de participantes (opcional)">
            <input className="input" type="number" inputMode="numeric" min={1} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Sem limite" />
          </Label>

          <button type="button" onClick={() => setHide((v) => !v)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left">
            <EyeOff className="size-5 text-brand" />
            <span className="flex-1">
              <span className="block text-sm font-semibold">Ocultar presenças aos jogadores</span>
              <span className="block text-xs text-neutral-500">Os jogadores veem os totais, mas não os nomes</span>
            </span>
            <Toggle on={hide} />
          </button>

          {/* Recorrência */}
          {editing ? (
            event!.recurrence_group_id && (
              <p className="flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-neutral-600">
                <Repeat className="size-4 text-brand" /> Sessão de uma série {RECURRENCE_LABEL[event!.recurrence_rule].toLowerCase()}.
              </p>
            )
          ) : (
            <div className="rounded-2xl border border-line p-3">
              <p className="mb-2 flex items-center gap-2 text-sm font-medium text-neutral-600">
                <Repeat className="size-4" /> Recorrência
              </p>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 text-xs font-semibold">
                {(['none', 'weekly', 'biweekly'] as RecurrenceRule[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRule(r)}
                    className={`rounded-lg py-2 transition ${rule === r ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'}`}
                  >
                    {RECURRENCE_LABEL[r]}
                  </button>
                ))}
              </div>

              {rule !== 'none' && (
                <div className="mt-3 space-y-2">
                  <div className="flex gap-2 text-sm">
                    {(['weeks', 'until'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setEndKind(k)}
                        className={`flex-1 rounded-lg border py-2 font-semibold ${endKind === k ? 'border-brand bg-brand-50 text-brand' : 'border-line text-neutral-500'}`}
                      >
                        {k === 'weeks' ? 'Nº de semanas' : 'Data limite'}
                      </button>
                    ))}
                  </div>
                  {endKind === 'weeks' ? (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-neutral-600">Durante</span>
                      <input className="input w-20 px-3 text-center" type="number" inputMode="numeric" min={1} max={104} value={weeks} onChange={(e) => setWeeks(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                      <span className="text-sm text-neutral-600">semanas</span>
                    </div>
                  ) : (
                    <input className="input" type="date" value={until} min={date} onChange={(e) => setUntil(e.target.value)} />
                  )}
                  <p className="text-xs text-neutral-500">
                    {sessions.length > 0 ? `Serão criadas ${sessions.length} ${sessions.length === 1 ? 'sessão' : 'sessões'}` : 'Nenhuma sessão'}
                    {sessions.length >= MAX_SESSIONS && ` (máximo ${MAX_SESSIONS})`}.
                  </p>
                </div>
              )}
            </div>
          )}

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <button className="btn-primary" disabled={saving}>
            {saving ? <Spinner /> : editing ? 'Guardar alterações' : 'Criar evento'}
          </button>
        </form>
      </Sheet>

      <ScopeSheet open={askScope} action="edit" onPick={save} onClose={() => setAskScope(false)} />
    </>
  )
}

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-neutral-600">{text}</span>
      {children}
    </label>
  )
}

export function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-brand-gradient' : 'bg-neutral-200'}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </span>
  )
}
