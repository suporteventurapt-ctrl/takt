import { useEffect, useState } from 'react'
import { Shield } from 'lucide-react'
import Sheet from './Sheet'
import ImagePicker from './ImagePicker'
import Spinner from './Spinner'
import { supabase } from '../lib/supabase'
import { uploadCrest } from '../lib/storage'
import { friendlyError } from '../lib/errors'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'

export default function EditTeamSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { team, refresh } = useTeam()
  const toast = useToast()
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && team) {
      setName(team.name)
      setFile(null)
    }
  }, [open, team])

  if (!team) return null

  async function save() {
    if (name.trim().length < 2) return toast('O nome deve ter pelo menos 2 caracteres.', 'error')
    setSaving(true)
    try {
      if (file) await uploadCrest(team!.id, file)
      if (name.trim() !== team!.name) {
        const { error } = await supabase.from('teams').update({ name: name.trim() }).eq('id', team!.id)
        if (error) throw error
      }
      await refresh()
      toast('Equipa atualizada.')
      onClose()
    } catch (e) {
      toast(friendlyError(e), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Editar equipa">
      <div className="mb-5 flex justify-center">
        <ImagePicker file={file} onChange={setFile} currentUrl={team.crest_url} label="Alterar escudo" fallback={<Shield className="size-10 text-neutral-300" />} />
      </div>
      <label className="mb-5 block">
        <span className="mb-1 block text-sm font-medium text-neutral-600">Nome da equipa</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      </label>
      <button className="btn-primary" onClick={save} disabled={saving}>
        {saving ? <Spinner /> : 'Guardar'}
      </button>
    </Sheet>
  )
}
