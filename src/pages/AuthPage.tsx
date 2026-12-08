import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound, MailCheck, Ticket } from 'lucide-react'
import Spinner from '../components/Spinner'
import { TaktMark } from '../components/TaktLogo'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/errors'
import { formatCode, pendingInvite } from '../lib/invite'
import { APP_NAME, APP_TAGLINE } from '../config'

export const RESET_PATH = '/redefinir-palavra-passe'

type Mode = 'login' | 'signup' | 'forgot'
type Sent = null | 'confirm' | 'reset'

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<Sent>(null)
  const invite = pendingInvite.get()

  function go(m: Mode) {
    setMode(m)
    setError(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === 'signup' && name.trim().length < 2) return setError('Indique o seu nome.')
    if (mode !== 'forgot' && password.length < 6) return setError('A palavra-passe deve ter pelo menos 6 caracteres.')
    setLoading(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: window.location.href },
        })
        if (error) throw error
        if (!data.session) setSent('confirm')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}${RESET_PATH}`,
        })
        if (error) throw error
        setSent('reset')
      }
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthScreen>
        <div className="card p-6 text-center">
          <div className="bg-brand-gradient mx-auto mb-4 grid size-14 place-items-center rounded-2xl text-white">
            <MailCheck className="size-7" />
          </div>
          <h2 className="text-xl font-bold">Verifique o seu e-mail</h2>
          <p className="mt-2 text-sm text-neutral-500">
            {sent === 'confirm' ? 'Enviámos um link de confirmação para ' : 'Se existir uma conta, enviámos um link para redefinir a palavra-passe para '}
            <b className="text-neutral-800">{email}</b>.
          </p>
          <button
            className="btn-ghost mt-6 w-full"
            onClick={() => {
              setSent(null)
              go('login')
            }}
          >
            Voltar ao início de sessão
          </button>
        </div>
      </AuthScreen>
    )
  }

  return (
    <AuthScreen>
      {invite && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          <Ticket className="size-5 shrink-0" />
          <span>
            Convite <b>{formatCode(invite)}</b> pronto. Entre ou crie conta para se juntar à equipa.
          </span>
        </div>
      )}

      <div className="card p-6">
        {mode === 'forgot' ? (
          <div className="mb-5">
            <button type="button" onClick={() => go('login')} className="mb-4 flex items-center gap-1 text-sm font-medium text-neutral-500">
              <ArrowLeft className="size-4" /> Voltar
            </button>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <KeyRound className="size-5 text-brand" /> Recuperar palavra-passe
            </h2>
            <p className="mt-1 text-sm text-neutral-500">Indique o e-mail da conta. Enviamos um link para definir uma nova.</p>
          </div>
        ) : (
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-neutral-100 p-1 text-sm font-semibold">
            {(['login', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => go(m)}
                className={`rounded-lg py-2 transition ${mode === m ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'}`}
              >
                {m === 'login' ? 'Entrar' : 'Criar conta'}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          {mode === 'signup' && (
            <Field label="Nome">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
            </Field>
          )}
          <Field label="E-mail">
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" required />
          </Field>
          {mode !== 'forgot' && (
            <Field label="Palavra-passe">
              <PasswordInput value={password} onChange={setPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            </Field>
          )}
          {mode === 'login' && (
            <div className="flex justify-end">
              <button type="button" onClick={() => go('forgot')} className="text-sm font-semibold text-brand hover:text-brand-hover">
                Esqueceu-se da palavra-passe?
              </button>
            </div>
          )}

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <button className="btn-primary !mt-5" disabled={loading}>
            {loading ? <Spinner /> : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}
          </button>
        </form>
      </div>
    </AuthScreen>
  )
}

export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface px-5 pb-10 pt-[calc(env(safe-area-inset-top)+48px)]">
      <div className="mx-auto max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <TaktMark size={72} />
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-neutral-900">{APP_NAME}</h1>
          <p className="mt-1 text-sm text-neutral-400">{APP_TAGLINE}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-neutral-600">{label}</span>
      {children}
    </label>
  )
}

export function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        className="input pr-12"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        minLength={6}
        required
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center text-neutral-400"
        aria-label={show ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
      >
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  )
}
