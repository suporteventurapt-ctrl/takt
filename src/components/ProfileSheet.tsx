import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, LogOut, Plus, User } from 'lucide-react'
import Sheet from './Sheet'
import ImagePicker from './ImagePicker'
import Crest from './Crest'
import Spinner from './Spinner'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import { supabase } from '../lib/supabase'
import { uploadAvatar } from '../lib/storage'
import { friendlyError } from '../lib/errors'

export default function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const { memberships, team, setActiveTeam } = useTeam()
  const toast = useToast()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setName(profile?.full_name ?? '')
      setFile(null)
    }
  }, [open, profile])

  const dirty = file !== null || name.trim() !== (profile?.full_name ?? '')

  async function save() {
    if (!user) return
    if (name.trim().length < 2) return toast('Indique o seu nome.', 'error')
    setSaving(true)
    try {
      if (file) await uploadAvatar(user.id, file)
      if (name.trim() !== profile?.full_name) {
        const { error } = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', user.id)
        if (error) throw error
      }
      await refreshProfile()
      setFile(null)
      toast('Perfil atualizado.')
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="O meu perfil">
      <div className="flex flex-col items-center gap-1 pb-4">
        <ImagePicker
          file={file}
          onChange={setFile}
          currentUrl={profile?.avatar_url}
          rounded="full"
          label="Alterar foto"
          fallback={<User className="size-10 text-neutral-400" />}
        />
        <p className="text-sm text-neutral-500">{user?.email}</p>
      </div>

      <label className="mb-1 block text-sm font-medium text-neutral-600">Nome</label>
      <input className="input mb-3" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      <button className="btn-primary" disabled={!dirty || saving} onClick={save}>
        {saving ? <Spinner /> : 'Guardar'}
      </button>

      <h3 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-neutral-400">As minhas equipas</h3>
      <div className="card divide-y divide-black/5 overflow-hidden">
        {memberships.map((m) => (
          <button
            key={m.team.id}
            onClick={() => {
              setActiveTeam(m.team.id)
              onClose()
            }}
            className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-neutral-50"
          >
            <Crest url={m.team.crest_url} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{m.team.name}</p>
              <p className="text-xs text-neutral-500">{m.role === 'admin' ? 'Admin' : 'Jogador'}</p>
            </div>
            {m.team.id === team?.id && <Check className="size-5 text-brand-500" />}
          </button>
        ))}
        <button
          onClick={() => {
            onClose()
            navigate('/nova-equipa')
          }}
          className="flex w-full items-center gap-3 px-4 py-3 text-left font-semibold text-brand-600 active:bg-neutral-50"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-brand-50">
            <Plus className="size-5" />
          </span>
          Criar ou entrar noutra equipa
        </button>
      </div>

      <button onClick={signOut} className="btn-ghost mt-6 w-full text-red-600">
        <LogOut className="size-5" /> Terminar sessão
      </button>
    </Sheet>
  )
}
