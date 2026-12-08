import { useState, type FormEvent } from 'react'
import { BarChart2, Check, ImageIcon, Megaphone, MessageCircle, Send, Trash2 } from 'lucide-react'
import Avatar from '../Avatar'
import { timeAgo } from '../../lib/feed'
import { REACTIONS, type PollOption, type PollVote, type Post, type PostComment, type Reaction } from '../../lib/types'

const KIND = {
  announcement: { label: 'Aviso', icon: Megaphone },
  photo: { label: 'Foto', icon: ImageIcon },
  poll: { label: 'Sondagem', icon: BarChart2 },
  callup: { label: 'Convocatória', icon: Megaphone },
} as const

interface Props {
  post: Post
  imageUrl?: string
  myId: string
  canDelete: boolean
  canModerate: boolean
  reactions: { user_id: string; emoji: string }[]
  comments: PostComment[]
  options: PollOption[]
  votes: PollVote[]
  onReact: (emoji: Reaction, active: boolean) => void
  onVote: (optionId: string) => void
  onComment: (body: string) => Promise<boolean>
  onDeleteComment: (id: string) => void
  onDelete: () => void
}

export default function PostCard(p: Props) {
  const { post, myId } = p
  const [showComments, setShowComments] = useState(false)
  const kind = KIND[post.kind]
  const KindIcon = kind.icon

  return (
    <article className="card overflow-hidden">
      <header className="flex items-center gap-3 px-4 pt-4">
        <Avatar name={post.author?.full_name} url={post.author?.avatar_url} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{post.author?.full_name ?? 'Membro'}</p>
          <p className="flex items-center gap-1 text-xs text-neutral-500">
            <KindIcon className="size-3" /> {kind.label} · {timeAgo(post.created_at)}
          </p>
        </div>
        {p.canDelete && (
          <button
            onClick={() => confirm('Apagar esta publicação?') && p.onDelete()}
            className="grid size-8 place-items-center rounded-full text-neutral-300 hover:text-red-600"
            aria-label="Apagar publicação"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </header>

      {post.body && (
        <p className={`whitespace-pre-line px-4 pt-3 text-[15px] leading-relaxed ${post.kind === 'poll' ? 'font-bold' : ''}`}>{post.body}</p>
      )}

      {post.kind === 'photo' && (
        <div className="mt-3 bg-neutral-100">
          {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" className="max-h-[480px] w-full object-cover" /> : <div className="aspect-video" />}
        </div>
      )}

      {post.kind === 'poll' && <Poll options={p.options} votes={p.votes} myId={myId} onVote={p.onVote} />}

      {/* Reações + comentários */}
      <div className="flex items-center gap-1.5 px-4 py-3">
        {REACTIONS.map((emoji) => {
          const count = p.reactions.filter((r) => r.emoji === emoji).length
          const mine = p.reactions.some((r) => r.emoji === emoji && r.user_id === myId)
          return (
            <button
              key={emoji}
              onClick={() => p.onReact(emoji, mine)}
              aria-pressed={mine}
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm transition active:scale-90 ${
                mine ? 'border-brand-200 bg-brand-50 font-bold text-brand' : 'border-line bg-white text-neutral-500'
              }`}
            >
              <span>{emoji}</span>
              {count > 0 && <span className="text-xs tabular-nums">{count}</span>}
            </button>
          )
        })}
        <button onClick={() => setShowComments((v) => !v)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-neutral-500">
          <MessageCircle className="size-4" />
          {p.comments.length > 0 && <span className="tabular-nums">{p.comments.length}</span>}
        </button>
      </div>

      {showComments && <Comments {...p} />}
    </article>
  )
}

function Poll({ options, votes, myId, onVote }: { options: PollOption[]; votes: PollVote[]; myId: string; onVote: (id: string) => void }) {
  const total = votes.length
  const mine = votes.find((v) => v.user_id === myId)?.option_id
  return (
    <div className="space-y-2 px-4 pt-3">
      {options.map((o) => {
        const n = votes.filter((v) => v.option_id === o.id).length
        const pct = total ? Math.round((n / total) * 100) : 0
        const me = mine === o.id
        return (
          <button
            key={o.id}
            onClick={() => !me && onVote(o.id)}
            className={`relative flex h-11 w-full items-center overflow-hidden rounded-xl border text-left text-sm transition active:scale-[.99] ${me ? 'border-brand' : 'border-line'}`}
          >
            <span className={`absolute inset-y-0 left-0 transition-all duration-500 ${me ? 'bg-brand-100' : 'bg-neutral-100'}`} style={{ width: `${pct}%` }} />
            <span className="relative flex flex-1 items-center gap-2 px-3 font-semibold">
              {me && <Check className="size-4 text-brand" strokeWidth={3} />}
              {o.label}
            </span>
            <span className={`relative px-3 text-xs font-bold tabular-nums ${me ? 'text-brand' : 'text-neutral-500'}`}>{pct}%</span>
          </button>
        )
      })}
      <p className="text-xs text-neutral-400">
        {total} {total === 1 ? 'voto' : 'votos'}
        {mine ? ' · pode mudar o seu voto' : ''}
      </p>
    </div>
  )
}

function Comments({ comments, myId, canModerate, onComment, onDeleteComment }: Props) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setSending(true)
    if (await onComment(text.trim())) setText('')
    setSending(false)
  }

  return (
    <div className="border-t border-line bg-surface/60 px-4 py-3">
      <ul className="space-y-3">
        {comments.map((c) => (
          <li key={c.id} className="group flex gap-2.5">
            <Avatar name={c.author?.full_name} url={c.author?.avatar_url} size={28} />
            <div className="min-w-0 flex-1">
              <div className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-white px-3 py-2 ring-1 ring-line">
                <p className="text-xs font-bold">{c.author?.full_name ?? 'Membro'}</p>
                <p className="whitespace-pre-line break-words text-sm">{c.body}</p>
              </div>
              <p className="mt-0.5 flex gap-2 pl-1 text-[11px] text-neutral-400">
                {timeAgo(c.created_at)}
                {(c.author_id === myId || canModerate) && (
                  <button onClick={() => onDeleteComment(c.id)} className="font-semibold hover:text-red-600">
                    Apagar
                  </button>
                )}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className={`flex gap-2 ${comments.length ? 'mt-3' : ''}`}>
        <input className="input h-10 py-2 text-sm" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Escreva um comentário…" />
        <button disabled={sending || !text.trim()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white disabled:opacity-40" aria-label="Enviar">
          <Send className="size-4" />
        </button>
      </form>
    </div>
  )
}
