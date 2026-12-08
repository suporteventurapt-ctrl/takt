import { useEffect, useRef, useState } from 'react'
import { BarChart2, ImagePlus, Megaphone, Plus, X } from 'lucide-react'
import Sheet from '../Sheet'
import Spinner from '../Spinner'
import { supabase } from '../../lib/supabase'
import { uploadPostImage } from '../../lib/feed'
import { friendlyError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import { useTeam } from '../../context/TeamContext'
import { useToast } from '../../context/ToastContext'

type Mode = 'announcement' | 'photo' | 'poll'
const MODES = [
  { id: 'announcement' as Mode, label: 'Aviso', icon: Megaphone },
  { id: 'photo' as Mode, label: 'Foto', icon: ImagePlus },
  { id: 'poll' as Mode, label: 'Sondagem', icon: BarChart2 },
]

export default function ComposerSheet({ open, initial, onClose, onPosted }: { open: boolean; initial: Mode; onClose: () => void; onPosted: () => void }) {
  const { user } = useAuth()
  const { team } = useTeam()
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<Mode>(initial)
  const [body, setBody] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [options, setOptions] = useState(['', ''])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setMode(initial)
    setBody('')
    setFile(null)
    setOptions(['', ''])
    setError(null)
  }, [open, initial])

  useEffect(() => {
    if (!file) return setPreview(null)
    const u = URL.createObjectURL(file)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  async function submit() {
    if (!team || !user) return
    setError(null)
    if (mode === 'announcement' && !body.trim()) return setError('Escreva o aviso.')
    if (mode === 'photo' && !file) return setError('Escolha uma foto.')
    const opts = options.map((o) => o.trim()).filter(Boolean)
    if (mode === 'poll' && !body.trim()) return setError('Escreva a pergunta.')
    if (mode === 'poll' && opts.length < 2) return setError('Indique pelo menos 2 opções.')

    setSending(true)
    let path: string | null = null
    try {
      if (mode === 'photo' && file) path = await uploadPostImage(team.id, user.id, file)
      const { error } = await supabase.rpc('create_post', {
        p_team: team.id,
        p_kind: mode,
        p_body: body,
        p_image_path: path,
        p_options: mode === 'poll' ? opts : null,
      })
      if (error) throw error
      toast('Publicado no Vestiário.')
      onPosted()
      onClose()
    } catch (e) {
      if (path) supabase.storage.from('post-images').remove([path])
      setError(friendlyError(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Nova publicação">
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 text-sm font-semibold">
        {MODES.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setMode(id)} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === id ? 'bg-white text-brand shadow-sm' : 'text-neutral-500'}`}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {mode === 'photo' && (
        <button type="button" onClick={() => fileInput.current?.click()} className="mb-3 block w-full overflow-hidden rounded-2xl border border-dashed border-line bg-surface">
          {preview ? (
            <img src={preview} alt="" className="max-h-72 w-full object-cover" />
          ) : (
            <span className="flex h-40 flex-col items-center justify-center gap-2 text-sm font-medium text-neutral-500">
              <ImagePlus className="size-7 text-brand" /> Escolher foto
            </span>
          )}
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </button>
      )}

      <textarea
        className="input min-h-24 resize-none"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        placeholder={mode === 'poll' ? 'Pergunta (ex.: Que dia preferem para o jantar?)' : mode === 'photo' ? 'Legenda (opcional)' : 'Escreva um aviso para a equipa…'}
      />

      {mode === 'poll' && (
        <div className="mt-3 space-y-2">
          {options.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" value={o} maxLength={80} placeholder={`Opção ${i + 1}`} onChange={(e) => setOptions((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))} />
              {options.length > 2 && (
                <button type="button" onClick={() => setOptions((arr) => arr.filter((_, j) => j !== i))} className="grid w-12 shrink-0 place-items-center rounded-xl border border-line text-neutral-400" aria-label="Remover opção">
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          {options.length < 6 && (
            <button type="button" onClick={() => setOptions((arr) => [...arr, ''])} className="inline-flex items-center gap-1 text-sm font-semibold text-brand">
              <Plus className="size-4" /> Adicionar opção
            </button>
          )}
        </div>
      )}

      {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <button className="btn-primary mt-4" onClick={submit} disabled={sending}>
        {sending ? <Spinner /> : 'Publicar'}
      </button>
    </Sheet>
  )
}
