import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ChevronRight, Copy, Link2, Pencil, RefreshCw, Share2, Shield, Users } from 'lucide-react'
import Avatar from '../components/Avatar'
import Crest from '../components/Crest'
import Spinner from '../components/Spinner'
import EditMemberSheet from '../components/EditMemberSheet'
import EditTeamSheet from '../components/EditTeamSheet'
import { supabase } from '../lib/supabase'
import { POSITIONS } from '../lib/positions'
import { formatCode, inviteLink } from '../lib/invite'
import { friendlyError } from '../lib/errors'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { Member, Position } from '../lib/types'

type Filter = 'all' | Position

export default function EquipaPage() {
  const { user } = useAuth()
  const { team, isAdmin } = useTeam()
  const toast = useToast()
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<Member | null>(null)
  const [editTeam, setEditTeam] = useState(false)

  const load = useCallback(async () => {
    if (!team) return
    const { data, error } = await supabase
      .from('team_members')
      .select('team_id, user_id, role, position, shirt_number, joined_at, profile:profiles(id, full_name, avatar_url)')
      .eq('team_id', team.id)
    if (error) toast(friendlyError(error), 'error')
    setMembers((data ?? []) as unknown as Member[])
    setLoading(false)
  }, [team, toast])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  // Atualiza o plantel em tempo real quando alguém entra/sai/é editado (se o Realtime estiver ativo)
  useEffect(() => {
    if (!team) return
    const ch = supabase
      .channel(`members-${team.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members', filter: `team_id=eq.${team.id}` }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [team, load])

  const groups = useMemo(() => {
    const sorted = [...members].sort(
      (a, b) => (a.shirt_number ?? 999) - (b.shirt_number ?? 999) || (a.profile?.full_name ?? '').localeCompare(b.profile?.full_name ?? '')
    )
    const list = [
      ...POSITIONS.map((p) => ({ key: p.value as string, title: p.plural, items: sorted.filter((m) => m.position === p.value) })),
      { key: 'none', title: 'Sem posição', items: sorted.filter((m) => !m.position) },
    ]
    return list.filter((g) => g.items.length && (filter === 'all' || g.key === filter))
  }, [members, filter])

  if (!team) return null

  return (
    <div className="space-y-5">
      {/* Cabeçalho da equipa */}
      <section className="card relative overflow-hidden p-5">
        <div className="bg-brand-gradient absolute -right-10 -top-10 size-40 rounded-full opacity-10" />
        <div className="relative flex items-center gap-4">
          <Crest url={team.crest_url} name={team.name} size={64} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold tracking-tight">{team.name}</h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-neutral-500">
              ⚽ Futebol · <Users className="size-3.5" /> {members.length} {members.length === 1 ? 'membro' : 'membros'}
            </p>
          </div>
          {isAdmin && (
            <button onClick={() => setEditTeam(true)} className="grid size-10 place-items-center rounded-full bg-neutral-100 text-neutral-600" aria-label="Editar equipa">
              <Pencil className="size-4" />
            </button>
          )}
        </div>
      </section>

      {isAdmin && <InviteCard />}

      {/* Filtros por posição */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {[{ value: 'all' as Filter, plural: 'Todos' }, ...POSITIONS].map((p) => (
          <button
            key={p.value}
            onClick={() => setFilter(p.value)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === p.value ? 'bg-neutral-900 text-white' : 'border border-black/5 bg-white text-neutral-600'
            }`}
          >
            {p.plural}
          </button>
        ))}
      </div>

      {/* Plantel */}
      {loading ? (
        <div className="grid place-items-center py-12 text-brand-500">
          <Spinner className="size-7" />
        </div>
      ) : groups.length === 0 ? (
        <div className="card px-6 py-10 text-center text-sm text-neutral-500">Nenhum jogador nesta posição.</div>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-2 flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-neutral-400">
              {g.title} <span>{g.items.length}</span>
            </h2>
            <ul className="card divide-y divide-black/5 overflow-hidden">
              {g.items.map((m) => (
                <li key={m.user_id}>
                  <MemberRow member={m} isMe={m.user_id === user?.id} canEdit={isAdmin} onClick={() => setEditing(m)} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <EditMemberSheet member={editing} isMe={editing?.user_id === user?.id} onClose={() => setEditing(null)} onSaved={load} />
      <EditTeamSheet open={editTeam} onClose={() => setEditTeam(false)} />
    </div>
  )
}

function MemberRow({ member: m, isMe, canEdit, onClick }: { member: Member; isMe: boolean; canEdit: boolean; onClick: () => void }) {
  const pos = POSITIONS.find((p) => p.value === m.position)
  const content = (
    <>
      <div className="relative">
        <Avatar name={m.profile?.full_name} url={m.profile?.avatar_url} size={46} />
        {m.shirt_number != null && (
          <span className="bg-brand-gradient absolute -bottom-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {m.shirt_number}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {m.profile?.full_name ?? 'Sem nome'}
          {isMe && <span className="ml-1.5 text-xs font-medium text-neutral-400">(eu)</span>}
        </p>
        <p className="text-sm text-neutral-500">{pos?.label ?? 'Sem posição'}</p>
      </div>
      <div className="flex items-center gap-2">
        {m.shirt_number != null && <span className="font-mono text-lg font-bold text-neutral-300">#{m.shirt_number}</span>}
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${
            m.role === 'admin' ? 'bg-brand-50 text-brand-600' : 'bg-neutral-100 text-neutral-500'
          }`}
        >
          {m.role === 'admin' ? 'Admin' : 'Jogador'}
        </span>
        {canEdit && <ChevronRight className="size-4 text-neutral-300" />}
      </div>
    </>
  )
  return canEdit ? (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-neutral-50">
      {content}
    </button>
  ) : (
    <div className="flex items-center gap-3 px-4 py-3">{content}</div>
  )
}

function InviteCard() {
  const { team, refresh } = useTeam()
  const toast = useToast()
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [regenerating, setRegenerating] = useState(false)
  if (!team) return null

  const link = inviteLink(team.invite_code)

  async function copy(text: string, which: 'code' | 'link') {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(which)
      toast(which === 'code' ? 'Código copiado.' : 'Link copiado.')
      setTimeout(() => setCopied(null), 1800)
    } catch {
      toast('Não foi possível copiar.', 'error')
    }
  }

  async function share() {
    try {
      await navigator.share({ title: team!.name, text: `Junta-te à ${team!.name}! Código: ${formatCode(team!.invite_code)}`, url: link })
    } catch {
      /* cancelado */
    }
  }

  async function regenerate() {
    if (!confirm('Gerar um novo código? O código e link atuais deixam de funcionar.')) return
    setRegenerating(true)
    const { error } = await supabase.rpc('regenerate_invite_code', { p_team: team!.id })
    if (error) toast(friendlyError(error), 'error')
    else {
      await refresh()
      toast('Novo código gerado.')
    }
    setRegenerating(false)
  }

  return (
    <section className="bg-brand-gradient relative overflow-hidden rounded-[1.25rem] p-5 text-white shadow-lg shadow-brand-500/25">
      <Shield className="absolute -bottom-6 -right-6 size-32 opacity-10" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-white/85">Código de convite</p>
          <button onClick={regenerate} disabled={regenerating} className="flex items-center gap-1 text-xs font-semibold text-white/80" aria-label="Gerar novo código">
            <RefreshCw className={`size-3.5 ${regenerating ? 'animate-spin' : ''}`} /> Novo
          </button>
        </div>
        <button onClick={() => copy(team.invite_code, 'code')} className="mt-1 flex items-center gap-3">
          <span className="font-mono text-3xl font-extrabold tracking-[0.18em]">{formatCode(team.invite_code)}</span>
          {copied === 'code' ? <Check className="size-5" /> : <Copy className="size-5 opacity-80" />}
        </button>
        <p className="mt-1 text-xs text-white/75">Partilhe com os jogadores para entrarem na equipa.</p>

        <div className="mt-4 flex gap-2">
          <button onClick={() => copy(link, 'link')} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/20 py-2.5 text-sm font-semibold backdrop-blur active:bg-white/30">
            {copied === 'link' ? <Check className="size-4" /> : <Link2 className="size-4" />} Copiar link
          </button>
          {'share' in navigator && (
            <button onClick={share} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-brand-600 active:bg-white/90">
              <Share2 className="size-4" /> Partilhar
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
