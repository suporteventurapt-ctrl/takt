export type Role = 'admin' | 'player'
export type Position = 'guarda_redes' | 'defesa' | 'medio' | 'avancado'

export interface Profile {
  id: string
  full_name: string | null
  avatar_url: string | null
}

export interface Team {
  id: string
  name: string
  crest_url: string | null
  sport: 'futebol'
  invite_code: string
  created_by: string | null
  created_at: string
}

export interface Membership {
  role: Role
  team: Team
}

export interface Member {
  team_id: string
  user_id: string
  role: Role
  position: Position | null
  shirt_number: number | null
  joined_at: string
  profile: Profile | null
}

export type EventType = 'treino' | 'jogo' | 'reuniao' | 'social'
export type RecurrenceRule = 'none' | 'weekly' | 'biweekly'
export type RsvpStatus = 'present' | 'absent'

export interface TeamEvent {
  id: string
  team_id: string
  title: string
  event_type: EventType
  starts_at: string
  ends_at: string
  location: string | null
  description: string | null
  max_participants: number | null
  hide_attendance_for_players: boolean
  recurrence_group_id: string | null
  recurrence_rule: RecurrenceRule
  callup_published_at: string | null
  created_at: string
}

export interface EventSummary {
  event_id: string
  present: number
  absent: number
  no_response: number
  my_status: RsvpStatus | null
}

export interface Rsvp {
  event_id: string
  user_id: string
  status: RsvpStatus | null
}

export type CallupStatus = 'titular' | 'suplente'
export type Formation = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1'

export interface Callup {
  event_id: string
  user_id: string
  status: CallupStatus
}

export interface LineupPosition {
  slot: string
  user_id: string
  x: number
  y: number
}

export interface Lineup {
  event_id: string
  team_id: string
  formation: Formation
  positions: LineupPosition[]
  updated_at: string
}

export type PostKind = 'announcement' | 'photo' | 'poll' | 'callup'
export const REACTIONS = ['👍', '🔥', '💪', '👏'] as const
export type Reaction = (typeof REACTIONS)[number]

export interface Post {
  id: string
  team_id: string
  author_id: string | null
  kind: PostKind
  body: string | null
  image_path: string | null
  event_id: string | null
  payload: { titulares?: number; suplentes?: number; published_at?: string }
  created_at: string
  author: Profile | null
  event: Pick<TeamEvent, 'id' | 'title' | 'starts_at' | 'ends_at' | 'location' | 'event_type'> | null
}

export interface PostComment {
  id: string
  post_id: string
  author_id: string
  body: string
  created_at: string
  author: Profile | null
}

export interface PollOption {
  id: string
  post_id: string
  label: string
  position: number
}

export interface PollVote {
  post_id: string
  option_id: string
  user_id: string
}
