import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart2, ImagePlus, Megaphone, MessagesSquare } from 'lucide-react'
import Avatar from '../components/Avatar'
import Spinner from '../components/Spinner'
import PostCard from '../components/feed/PostCard'
import CallupCard from '../components/feed/CallupCard'
import ComposerSheet from '../components/feed/ComposerSheet'
import { supabase } from '../lib/supabase'
import { loadFeed, signedUrls, type FeedData } from '../lib/feed'
import { friendlyError } from '../lib/errors'
import { useTeamRealtime } from '../lib/useRealtime'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { Post, PostComment, Reaction } from '../lib/types'

type Mode = 'announcement' | 'photo' | 'poll'
const EMPTY: FeedData = { posts: [], reactions: [], comments: [], options: [], votes: [], myCallups: {} }

export default function VestiarioPage() {
  const { user, profile } = useAuth()
  const { team, isAdmin } = useTeam()
  const toast = useToast()
  const [feed, setFeed] = useState<FeedData>(EMPTY)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [composer, setComposer] = useState<Mode | null>(null)

  const load = useCallback(async () => {
    if (!team || !user) return
    try {
      const data = await loadFeed(team.id, user.id)
      setFeed(data)
      const paths = data.posts.map((p) => p.image_path).filter(Boolean) as string[]
      if (paths.length) setUrls(await signedUrls(paths))
    } catch (e) {
      toast(friendlyError(e), 'error')
    }
    setLoading(false)
  }, [team, user, toast])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  useTeamRealtime('feed', team?.id, ['posts', 'post_reactions', 'post_comments', 'poll_votes', 'event_callups'], load)

  // Convocatórias de jogos por realizar sobem para o topo
  const { highlights, rest } = useMemo(() => {
    const now = Date.now()
    const isLive = (p: Post) => p.kind === 'callup' && p.event && new Date(p.event.ends_at).getTime() > now
    return {
      highlights: feed.posts.filter(isLive).sort((a, b) => a.event!.starts_at.localeCompare(b.event!.starts_at)),
      rest: feed.posts.filter((p) => !isLive(p)),
    }
  }, [feed.posts])

  if (!team || !user) return null
  const me = user.id

  // ---------- Ações (otimistas) ----------
  async function react(post: Post, emoji: Reaction, active: boolean) {
    const prev = feed.reactions
    setFeed((f) => ({
      ...f,
      reactions: active
        ? f.reactions.filter((r) => !(r.post_id === post.id && r.user_id === me && r.emoji === emoji))
        : [...f.reactions, { post_id: post.id, user_id: me, emoji }],
    }))
    const { error } = active
      ? await supabase.from('post_reactions').delete().match({ post_id: post.id, user_id: me, emoji })
      : await supabase.from('post_reactions').insert({ post_id: post.id, user_id: me, team_id: team!.id, emoji })
    if (error && error.code !== '23505') {
      setFeed((f) => ({ ...f, reactions: prev }))
      toast(friendlyError(error), 'error')
    }
  }

  async function vote(post: Post, optionId: string) {
    const prev = feed.votes
    setFeed((f) => ({ ...f, votes: [...f.votes.filter((v) => !(v.post_id === post.id && v.user_id === me)), { post_id: post.id, option_id: optionId, user_id: me }] }))
    const { error } = await supabase.rpc('vote_poll', { p_option: optionId })
    if (error) {
      setFeed((f) => ({ ...f, votes: prev }))
      toast(friendlyError(error), 'error')
    }
  }

  async function comment(post: Post, body: string) {
    const { data, error } = await supabase
      .from('post_comments')
      .insert({ post_id: post.id, team_id: team!.id, body })
      .select('id, post_id, author_id, body, created_at, author:profiles(id, full_name, avatar_url)')
      .single()
    if (error) {
      toast(friendlyError(error), 'error')
      return false
    }
    setFeed((f) => ({ ...f, comments: [...f.comments.filter((c) => c.id !== data.id), data as unknown as PostComment] }))
    return true
  }

  async function deleteComment(id: string) {
    const { error } = await supabase.from('post_comments').delete().eq('id', id)
    if (error) return toast(friendlyError(error), 'error')
    setFeed((f) => ({ ...f, comments: f.comments.filter((c) => c.id !== id) }))
  }

  async function deletePost(post: Post) {
    const { error } = await supabase.from('posts').delete().eq('id', post.id)
    if (error) return toast(friendlyError(error), 'error')
    if (post.image_path) supabase.storage.from('post-images').remove([post.image_path])
    setFeed((f) => ({ ...f, posts: f.posts.filter((p) => p.id !== post.id) }))
    toast('Publicação apagada.')
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Vestiário</h1>

      {/* Compositor */}
      <div className="card p-3">
        <button onClick={() => setComposer('announcement')} className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left">
          <Avatar name={profile?.full_name} url={profile?.avatar_url} size={38} />
          <span className="flex-1 rounded-full bg-surface px-4 py-2.5 text-sm text-neutral-400">Partilhe algo com a equipa…</span>
        </button>
        <div className="mt-2 grid grid-cols-3 gap-1 border-t border-line pt-2 text-sm font-semibold text-neutral-600">
          {[
            { m: 'announcement' as Mode, label: 'Aviso', icon: Megaphone },
            { m: 'photo' as Mode, label: 'Foto', icon: ImagePlus },
            { m: 'poll' as Mode, label: 'Sondagem', icon: BarChart2 },
          ].map(({ m, label, icon: Icon }) => (
            <button key={m} onClick={() => setComposer(m)} className="flex items-center justify-center gap-1.5 rounded-lg py-2 active:bg-neutral-50">
              <Icon className="size-4 text-brand" /> {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid place-items-center py-16 text-brand">
          <Spinner className="size-7" />
        </div>
      ) : (
        <>
          {highlights.map((p) => (
            <CallupCard key={p.id} post={p} my={feed.myCallups[p.event_id!]} highlight />
          ))}

          {rest.length === 0 && highlights.length === 0 && (
            <div className="card flex flex-col items-center px-6 py-12 text-center">
              <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand">
                <MessagesSquare className="size-8" />
              </div>
              <h2 className="text-lg font-bold">O balneário está calmo</h2>
              <p className="mt-1 max-w-xs text-sm text-neutral-500">Publique o primeiro aviso, uma foto do treino ou uma sondagem.</p>
            </div>
          )}

          {rest.map((p) =>
            p.kind === 'callup' ? (
              <CallupCard key={p.id} post={p} my={feed.myCallups[p.event_id!]} />
            ) : (
              <PostCard
                key={p.id}
                post={p}
                imageUrl={p.image_path ? urls[p.image_path] : undefined}
                myId={me}
                canDelete={isAdmin || p.author_id === me}
                canModerate={isAdmin}
                reactions={feed.reactions.filter((r) => r.post_id === p.id)}
                comments={feed.comments.filter((c) => c.post_id === p.id)}
                options={feed.options.filter((o) => o.post_id === p.id)}
                votes={feed.votes.filter((v) => v.post_id === p.id)}
                onReact={(e, a) => react(p, e, a)}
                onVote={(o) => vote(p, o)}
                onComment={(b) => comment(p, b)}
                onDeleteComment={deleteComment}
                onDelete={() => deletePost(p)}
              />
            )
          )}
        </>
      )}

      <ComposerSheet open={composer !== null} initial={composer ?? 'announcement'} onClose={() => setComposer(null)} onPosted={load} />
    </div>
  )
}
