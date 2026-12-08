import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BadgeCheck, CircleSlash, Megaphone, Send } from 'lucide-react'
import Avatar from '../Avatar'
import Spinner from '../Spinner'
import { supabase } from '../../lib/supabase'
import { POSITIONS, positionLabel } from '../../lib/positions'
import { friendlyError } from '../../lib/errors'
import { useTeamRealtime } from '../../lib/useRealtime'
import { useToast } from '../../context/ToastContext'
import type { CallupStatus, Member, RsvpStatus, TeamEvent } from '../../lib/types'

type Draft = Record<string, CallupStatus>

interface Props {
  event: TeamEvent
  members: Member[]
  rsvps: Record<string, RsvpStatus | null>
  isAdmin: boolean
  myId?: string
  onPublished: () => void
}

const posOrder = (m: Member) => {
  const i = POSITIONS.findIndex((p) => p.value === m.position)
  return i < 0 ? 99 : i
}
const byPosition = (a: Member, b: Member) =>
  posOrder(a) - posOrder(b) || (a.shirt_number ?? 999) - (b.shirt_number ?? 999) || (a.profile?.full_name ?? '').localeCompare(b.profile?.full_name ?? '')

const same = (a: Draft, b: Draft) => {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

const timeFmt = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function CallupTab({ event, members, rsvps, isAdmin, myId, onPublished }: Props) {
  const toast = useToast()
  const [published, setPublished] = useState<Draft>({})
  const [draft, setDraft] = useState<Draft>({})
  const [loading, setLoading] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const dirtyRef = useRef(false)

  const dirty = !same(draft, published)
  dirtyRef.current = dirty

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('event_callups').select('user_id, status').eq('event_id', event.id)
    if (error) toast(friendlyError(error), 'error')
    const map: Draft = Object.fromEntries((data ?? []).map((c) => [c.user_id, c.status as CallupStatus]))
    setPublished(map)
    if (!dirtyRef.current) setDraft(map) // não esmaga um rascunho em curso
    setLoading(false)
  }, [event.id, toast])

  useEffect(() => {
    load()
  }, [load])

  useTeamRealtime('callups', event.team_id, ['event_callups'], load)

  const isPublished = !!event.callup_published_at
  const counts = useMemo(() => {
    const v = Object.values(draft)
    return { titular: v.filter((s) => s === 'titular').length, suplente: v.filter((s) => s === 'suplente').length }
  }, [draft])

  function toggle(userId: string, status: CallupStatus) {
    setDraft((d) => {
      const next = { ...d }
      if (next[userId] === status) delete next[userId]
      else next[userId] = status
      return next
    })
  }

  async function publish() {
    setPublishing(true)
    const payload = Object.entries(draft).map(([user_id, status]) => ({ user_id, status }))
    const { error } = await supabase.rpc('publish_callup', { p_event: event.id, p_callups: payload })
    setPublishing(false)
    if (error) return toast(friendlyError(error), 'error')
    setPublished(draft)
    toast(isPublished ? 'Convocatória atualizada.' : 'Convocatória publicada.')
    onPublished()
  }

  if (loading) {
    return (
      <div className="grid place-items-center py-16 text-brand">
        <Spinner className="size-7" />
      </div>
    )
  }

  const myCallup = myId ? published[myId] : undefined
  const banner = isPublished && <MyCallupBanner status={myCallup} />

  // ---------- Jogador: só leitura ----------
  if (!isAdmin) {
    if (!isPublished) {
      return (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand">
            <Megaphone className="size-8" />
          </div>
          <h2 className="text-lg font-bold">Convocatória por publicar</h2>
          <p className="mt-1 max-w-xs text-sm text-neutral-500">Assim que o treinador a publicar, aparece aqui quem foi chamado.</p>
        </div>
      )
    }
    const called = members.filter((m) => published[m.user_id])
    return (
      <div className="space-y-4">
        {banner}
        {(['titular', 'suplente'] as const).map((st) => (
          <ReadList key={st} title={st === 'titular' ? 'Titulares' : 'Suplentes'} members={called.filter((m) => published[m.user_id] === st).sort(byPosition)} myId={myId} />
        ))}
      </div>
    )
  }

  // ---------- Admin: seleção ----------
  const rank = (m: Member) => (rsvps[m.user_id] === 'present' ? 0 : rsvps[m.user_id] === 'absent' ? 2 : 1)
  const groups = [
    { title: 'Confirmaram presença', dot: '#22C55E', items: members.filter((m) => rank(m) === 0).sort(byPosition) },
    { title: 'Sem resposta', dot: '#9CA3AF', items: members.filter((m) => rank(m) === 1).sort(byPosition) },
    { title: 'Ausentes', dot: '#F59E0B', items: members.filter((m) => rank(m) === 2).sort(byPosition) },
  ].filter((g) => g.items.length)

  return (
    <div className="space-y-4">
      {banner}

      <div className="card flex items-center justify-between px-4 py-3 text-sm">
        <span>
          <b className="text-brand">{counts.titular}</b> titulares · <b>{counts.suplente}</b> suplentes
        </span>
        {counts.titular > 11 && <span className="text-xs font-semibold text-amber-600">Mais de 11 titulares</span>}
      </div>

      {groups.map((g) => (
        <section key={g.title} className="card p-4">
          <h3 className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
            <span className="size-2.5 rounded-sm" style={{ backgroundColor: g.dot }} />
            {g.title} · {g.items.length}
          </h3>
          <ul className="divide-y divide-line">
            {g.items.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 py-2.5">
                <Avatar name={m.profile?.full_name} url={m.profile?.avatar_url} size={38} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {m.profile?.full_name ?? 'Sem nome'}
                    {m.user_id === myId && <span className="ml-1 font-normal text-neutral-400">(eu)</span>}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {m.shirt_number != null && `#${m.shirt_number} · `}
                    {positionLabel(m.position)}
                  </p>
                </div>
                <div className="flex gap-1">
                  {(['titular', 'suplente'] as const).map((st) => {
                    const on = draft[m.user_id] === st
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => toggle(m.user_id, st)}
                        aria-pressed={on}
                        className={`h-8 rounded-lg border px-2.5 text-xs font-bold transition active:scale-95 ${
                          on
                            ? st === 'titular'
                              ? 'border-transparent bg-brand text-white'
                              : 'border-transparent bg-neutral-800 text-white'
                            : 'border-line bg-white text-neutral-500'
                        }`}
                      >
                        {st === 'titular' ? 'Titular' : 'Suplente'}
                      </button>
                    )
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* Barra de publicação */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+76px)] z-10">
        <div className="card p-3 shadow-lg">
          <p className="mb-2 text-center text-xs text-neutral-500">
            {dirty ? 'Tem alterações por publicar.' : isPublished ? `Publicada a ${timeFmt.format(new Date(event.callup_published_at!))}.` : 'Ainda não publicada.'}
          </p>
          <button
            onClick={publish}
            disabled={publishing || (!dirty && isPublished)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white shadow-md shadow-brand-500/30 transition hover:bg-brand-hover active:scale-[.98] disabled:opacity-50"
          >
            {publishing ? <Spinner /> : <Send className="size-4" />}
            {isPublished ? 'Atualizar Convocação' : 'Publicar Convocação'}
          </button>
        </div>
      </div>
    </div>
  )
}

function MyCallupBanner({ status }: { status?: CallupStatus }) {
  if (!status) {
    return (
      <div className="card flex items-center gap-3 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-400">
          <CircleSlash className="size-5" />
        </span>
        <div>
          <p className="font-bold">Não foi convocado</p>
          <p className="text-sm text-neutral-500">Fica para a próxima. Continue a trabalhar!</p>
        </div>
      </div>
    )
  }
  return (
    <div className="bg-brand-gradient flex items-center gap-3 rounded-[1.25rem] p-4 text-white shadow-lg shadow-brand-500/25">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/20">
        <BadgeCheck className="size-6" />
      </span>
      <div>
        <p className="text-lg font-extrabold leading-tight">Está convocado!</p>
        <p className="text-sm text-white/85">{status === 'titular' ? 'Titular neste jogo.' : 'No banco de suplentes.'}</p>
      </div>
    </div>
  )
}

function ReadList({ title, members, myId }: { title: string; members: Member[]; myId?: string }) {
  if (!members.length) return null
  return (
    <section className="card p-4">
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-neutral-400">
        {title} · {members.length}
      </h3>
      <ul className="divide-y divide-line">
        {members.map((m) => (
          <li key={m.user_id} className={`flex items-center gap-3 py-2.5 ${m.user_id === myId ? '-mx-2 rounded-xl bg-brand-50 px-2' : ''}`}>
            <Avatar name={m.profile?.full_name} url={m.profile?.avatar_url} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {m.profile?.full_name ?? 'Sem nome'}
                {m.user_id === myId && <span className="ml-1 font-normal text-brand">(eu)</span>}
              </p>
              <p className="text-xs text-neutral-500">{positionLabel(m.position)}</p>
            </div>
            {m.shirt_number != null && <span className="font-mono text-lg font-bold text-neutral-300">#{m.shirt_number}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
