import { useNavigate } from 'react-router-dom'
import { ChevronRight, Clock, MapPin, Megaphone } from 'lucide-react'
import { fullDate, timeRange } from '../../lib/events'
import { timeAgo } from '../../lib/feed'
import type { CallupStatus, Post } from '../../lib/types'

/** Cartão automático da convocatória. `highlight` = jogo por realizar (topo do feed). */
export default function CallupCard({ post, my, highlight }: { post: Post; my?: CallupStatus; highlight?: boolean }) {
  const navigate = useNavigate()
  const ev = post.event
  if (!ev) return null
  const open = () => navigate(`/eventos/${ev.id}?tab=convocacao`)
  const status = my === 'titular' ? 'Titular' : my === 'suplente' ? 'Suplente' : 'Não convocado'

  if (!highlight) {
    return (
      <button onClick={open} className="card flex w-full items-center gap-3 border-l-4 border-l-brand p-4 text-left">
        <Megaphone className="size-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">Convocatória · {ev.title}</span>
          <span className="block text-xs text-neutral-500">
            {timeAgo(post.created_at)} · {status}
          </span>
        </span>
        <ChevronRight className="size-4 text-neutral-300" />
      </button>
    )
  }

  return (
    <button onClick={open} className="bg-brand-gradient relative w-full overflow-hidden rounded-[1.25rem] p-5 text-left text-white shadow-lg shadow-brand-500/25">
      <Megaphone className="absolute -right-4 -top-3 size-28 rotate-12 opacity-10" />
      <span className="text-[11px] font-extrabold tracking-[0.14em] text-white/80">CONVOCATÓRIA</span>
      <h3 className="mt-1 text-xl font-extrabold leading-tight">{ev.title}</h3>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-white/90">
        <Clock className="size-3.5" /> {fullDate(ev.starts_at)} · {timeRange(ev)}
      </p>
      {ev.location && (
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-white/90">
          <MapPin className="size-3.5 shrink-0" /> {ev.location}
        </p>
      )}
      <div className="mt-4 flex items-center justify-between">
        <span className={`rounded-full px-3 py-1 text-sm font-bold ${my ? 'bg-white text-brand' : 'bg-white/20 text-white'}`}>{my ? `Convocado · ${status}` : status}</span>
        <span className="text-xs text-white/80">
          {post.payload.titulares ?? 0} titulares · {post.payload.suplentes ?? 0} suplentes
        </span>
      </div>
    </button>
  )
}
