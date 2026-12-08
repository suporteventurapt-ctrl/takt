import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { LinkIcon } from 'lucide-react'
import Spinner from '../components/Spinner'
import { AuthScreen, Field, PasswordInput } from './AuthPage'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

/**
 * Destino do link de recuperação enviado pelo Supabase.
 * O supabase-js troca o token do link por uma sessão; aqui só definimos a nova palavra-passe.
 */
export default function ResetPasswordPage() {
  const { session } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 6) return setError('A palavra-passe deve ter pelo menos 6 caracteres.')
    if (password !== confirm) return setError('As palavras-passe não coincidem.')
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (error) return setError(friendlyError(error))
    toast('Palavra-passe atualizada.')
    navigate('/', { replace: true })
  }

  if (!session) {
    return (
      <AuthScreen>
        <div className="card p-6 text-center">
          <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-neutral-100 text-neutral-400">
            <LinkIcon className="size-7" />
          </div>
          <h2 className="text-lg font-bold">Link inválido ou expirado</h2>
          <p className="mt-2 text-sm text-neutral-500">Peça um novo link em “Esqueceu-se da palavra-passe?”.</p>
          <button className="btn-primary mt-6" onClick={() => navigate('/', { replace: true })}>
            Voltar ao início de sessão
          </button>
        </div>
      </AuthScreen>
    )
  }

  return (
    <AuthScreen>
      <div className="card p-6">
        <h2 className="text-lg font-bold">Nova palavra-passe</h2>
        <p className="mb-5 mt-1 text-sm text-neutral-500">Conta: {session.user.email}</p>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Nova palavra-passe">
            <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" />
          </Field>
          <Field label="Confirmar palavra-passe">
            <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </Field>
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary !mt-5" disabled={loading}>
            {loading ? <Spinner /> : 'Guardar palavra-passe'}
          </button>
        </form>
      </div>
    </AuthScreen>
  )
}
