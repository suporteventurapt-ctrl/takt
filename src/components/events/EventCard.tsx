import { Clock, MapPin, Repeat } from 'lucide-react'
import CountBadges from './CountBadges'
import RsvpButtons from './RsvpButtons'
import { eventTypeMeta, monthShort, timeRange, weekdayLabel } from '../../lib/events'
import type { EventSummary, RsvpStatus, TeamEvent } from '../../lib/types'

interface Props {
  event: TeamEvent
  summary?: EventSummary
  canRespond: boolean
  onOpen: () => void
  onRsvp: (s: RsvpStatus | null) => void
}

export default function EventCard({ event: e, summary, canRespond, onOpen, onRsvp }: Props) {
  const meta = eventTypeMeta(e.event_type)
  const Icon = meta.icon
  const d = new Date(e.starts_at)
  const full = e.max_participants != null && (summary?.present ?? 0) >= e.max_participants

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(ev) => ev.key === 'Enter' && onOpen()}
      className="card cursor-pointer p-4 transition active:scale-[.99]"
    >
      <div className="flex gap-4">
        <div className="flex w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-surface py-2">
          <span className="text-2xl font-extrabold leading-none tabular-nums">{d.getDate()}</span>
          <span className="mt-1 text-[11px] font-bold tracking-wide text-brand">{monthShort(e.starts_at)}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg ${meta.color}`} title={meta.label}>
              <Icon className="size-3.5" />
            </span>
            <h3 className="line-clamp-2 font-bold leading-snug">{e.title}</h3>
            {e.recurrence_group_id && <Repeat className="mt-1 size-3.5 shrink-0 text-neutral-300" aria-label="Recorrente" />}
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-neutral-600">
            <Clock className="size-3.5 shrink-0 text-neutral-400" />
            {weekdayLabel(e.starts_at)} · {timeRange(e)}
          </p>
          {e.location && (
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-neutral-500">
              <MapPin className="size-3.5 shrink-0 text-neutral-400" />
              <span className="truncate">{e.location}</span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        {summary ? <CountBadges present={summary.present} absent={summary.absent} noResponse={summary.no_response} /> : <span className="h-6" />}
        <RsvpButtons status={summary?.my_status ?? null} onChange={onRsvp} disabled={!canRespond} full={full} />
      </div>
    </article>
  )
}
