import { supabase } from './supabase'
import { toWebp } from './image'
import type { Post, PostComment, PollOption, PollVote, CallupStatus } from './types'

export const POST_SELECT =
  'id, team_id, author_id, kind, body, image_path, event_id, payload, created_at, author:profiles(id, full_name, avatar_url), event:events(id, title, starts_at, ends_at, location, event_type)'

export interface FeedData {
  posts: Post[]
  reactions: { post_id: string; user_id: string; emoji: string }[]
  comments: PostComment[]
  options: PollOption[]
  votes: PollVote[]
  myCallups: Record<string, CallupStatus>
}

export async function loadFeed(teamId: string, userId: string): Promise<FeedData> {
  const { data, error } = await supabase.from('posts').select(POST_SELECT).eq('team_id', teamId).order('created_at', { ascending: false }).limit(40)
  if (error) throw error
  const posts = (data ?? []) as unknown as Post[]
  const ids = posts.map((p) => p.id)
  const pollIds = posts.filter((p) => p.kind === 'poll').map((p) => p.id)
  const eventIds = posts.filter((p) => p.kind === 'callup' && p.event_id).map((p) => p.event_id!)
  const none = Promise.resolve({ data: [] as never[], error: null })

  const [re, co, op, vo, cu] = await Promise.all([
    ids.length ? supabase.from('post_reactions').select('post_id, user_id, emoji').in('post_id', ids) : none,
    ids.length
      ? supabase.from('post_comments').select('id, post_id, author_id, body, created_at, author:profiles(id, full_name, avatar_url)').in('post_id', ids).order('created_at').limit(1000)
      : none,
    pollIds.length ? supabase.from('poll_options').select('id, post_id, label, position').in('post_id', pollIds).order('position') : none,
    pollIds.length ? supabase.from('poll_votes').select('post_id, option_id, user_id').in('post_id', pollIds) : none,
    eventIds.length ? supabase.from('event_callups').select('event_id, status').eq('user_id', userId).in('event_id', eventIds) : none,
  ])

  return {
    posts,
    reactions: (re.data ?? []) as FeedData['reactions'],
    comments: (co.data ?? []) as unknown as PostComment[],
    options: (op.data ?? []) as PollOption[],
    votes: (vo.data ?? []) as PollVote[],
    myCallups: Object.fromEntries(((cu.data ?? []) as { event_id: string; status: CallupStatus }[]).map((c) => [c.event_id, c.status])),
  }
}

// URLs assinados (bucket privado), com cache para não piscar a cada atualização
const urlCache = new Map<string, { url: string; exp: number }>()
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now()
  const missing = paths.filter((p) => !urlCache.has(p) || urlCache.get(p)!.exp < now + 60_000)
  if (missing.length) {
    const { data } = await supabase.storage.from('post-images').createSignedUrls(missing, 3600)
    for (const d of data ?? []) if (d.signedUrl && d.path) urlCache.set(d.path, { url: d.signedUrl, exp: now + 3600_000 })
  }
  return Object.fromEntries(paths.filter((p) => urlCache.has(p)).map((p) => [p, urlCache.get(p)!.url]))
}

export async function uploadPostImage(teamId: string, userId: string, file: File) {
  const blob = await toWebp(file)
  const path = `${teamId}/${userId}/${Date.now()}.webp`
  const { error } = await supabase.storage.from('post-images').upload(path, blob, { contentType: 'image/webp' })
  if (error) throw error
  return path
}

const rtf = new Intl.RelativeTimeFormat('pt-PT', { numeric: 'auto' })
const dateFmt = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short' })
export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'agora'
  if (s < 3600) return rtf.format(-Math.floor(s / 60), 'minute')
  if (s < 86400) return rtf.format(-Math.floor(s / 3600), 'hour')
  if (s < 7 * 86400) return rtf.format(-Math.floor(s / 86400), 'day')
  return dateFmt.format(new Date(iso))
}
