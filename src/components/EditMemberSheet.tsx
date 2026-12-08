import { useEffect, useState } from 'react'
import { ShieldCheck, Trash2 } from 'lucide-react'
import Sheet from './Sheet'
import Avatar from './Avatar'
import Spinner from './Spinner'
import { supabase } from '../lib/supabase'
import { POSITIONS } from '../lib/positions'
import { friendlyError } from '../lib/errors'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { Member, Position, Role } from '../lib/types'

interface Props {
  member: Member | null
  isMe: boolean
  onClose: () => void
  onSaved: () => void
}

export default function EditMemberSheet({ member, isMe, onClose, onSaved }: Props) {
  const { refresh } = useTeam()
  const toast = useToast()
  const [position, setPosition] = useState<Position | null>(null)
  const [number, setNumber] = useState('')
  const [role, setRole] = useState<Role>('player')
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)

  useEffect(() => {
    if (!member) return
    setPosition(member.position)
    setNumber(member.shirt_number?.toString() ?? '')
    setRole(member.role)
  }, [member])

  if (!member) return null
  const name = member.profile?.full_name ?? 'Jogador'

  async function save() {
    const n = number.trim() === '' ? null : Number(number)
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 99)) return toast('O número deve estar entre 1 e 99.', 'error')
    setSaving(true)
    const { error } = await supabase
      .from('team_members')
      .update({ position, shirt_number: n, role })
      .eq('team_id', member!.team_id)
      .eq('user_id', member!.user_id)
    setSaving(false)
    if (error) return toast(friendlyError(error), 'error')
    toast('Jogador atualizado.')
    if (isMe && role !== member!.role) await refresh()
    onSaved()
    onClose()
  }

  async function remove() {
    if (!confirm(isMe ? 'Sair desta equipa?' : `Remover ${name} da equipa?`)) return
    setRemoving(true)
    const { error } = await supabase.from('team_members').delete().eq('team_id', member!.team_id).eq('user_id', member!.user_id)
    setRemoving(false)
    if (error) return toast(friendlyError(error), 'error')
    toast(isMe ? 'Saiu da equipa.' : `${name} foi removido.`)
    onClose()
    if (isMe) await refresh()
    else onSaved()
  }

  return (
    <Sheet open={!!member} onClose={onClose} title="Editar jogador">
      <div className="mb-5 flex items-center gap-3">
        <Avatar name={name} url={member.profile?.avatar_url} size={52} />
        <div>
          <p className="font-bold">{name}</p>
          <p className="text-sm text-neutral-500">{member.role === 'admin' ? 'Admin' : 'Jogador'}</p>
        </div>
      </div>

      <p className="mb-2 text-sm font-medium text-neutral-600">Posição</p>
      <div className="mb-5 grid grid-cols-2 gap-2">
        {POSITIONS.map((p) => (
          <button
            key={p.value}
            type="button"
            onClick={() => setPosition(position === p.value ? null : p.value)}
            className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
              position === p.value ? 'bg-brand-gradient border-transparent text-white shadow-md shadow-brand-500/25' : 'border-line bg-white text-neutral-700'
            }`}
          >
            <span className="mr-1.5 font-mono text-xs opacity-70">{p.short}</span>
            {p.label}
          </button>
        ))}
      </div>

      <label className="mb-5 block">
        <span className="mb-2 block text-sm font-medium text-neutral-600">Número da camisola</span>
        <input
          className="input font-mono text-lg font-bold"
          type="number"
          inputMode="numeric"
          min={1}
          max={99}
          placeholder="—"
          value={number}
          onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 2))}
        />
      </label>

      <button
        type="button"
        onClick={() => setRole(role === 'admin' ? 'player' : 'admin')}
        className="mb-6 flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left"
      >
        <ShieldCheck className="size-5 text-brand-500" />
        <div className="flex-1">
          <p className="text-sm font-semibold">Permissões de admin</p>
          <p className="text-xs text-neutral-500">Pode gerir o plantel e convites</p>
        </div>
        <span className={`relative h-6 w-11 rounded-full transition ${role === 'admin' ? 'bg-brand-gradient' : 'bg-neutral-200'}`}>
          <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${role === 'admin' ? 'left-[22px]' : 'left-0.5'}`} />
        </span>
      </button>

      <button className="btn-primary" onClick={save} disabled={saving}>
        {saving ? <Spinner /> : 'Guardar alterações'}
      </button>
      <button onClick={remove} disabled={removing} className="btn-ghost mt-3 w-full text-red-600">
        {removing ? <Spinner /> : <Trash2 className="size-4" />} {isMe ? 'Sair da equipa' : 'Remover da equipa'}
      </button>
    </Sheet>
  )
}
