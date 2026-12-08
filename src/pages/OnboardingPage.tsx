import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, LogOut, Shield, Ticket, Trophy } from 'lucide-react'
import ImagePicker from '../components/ImagePicker'
import Spinner from '../components/Spinner'
import { supabase } from '../lib/supabase'
import { uploadCrest } from '../lib/storage'
import { friendlyError } from '../lib/errors'
import { formatCode, normalizeCode, pendingInvite } from '../lib/invite'
import { useAuth } from '../context/AuthContext'
import { useTeam } from '../context/TeamContext'
import { useToast } from '../context/ToastContext'
import type { Team } from '../lib/types'

type Step = 'choose' | 'create' | 'join'

export default function OnboardingPage({ canGoBack = false }: { canGoBack?: boolean }) {
  const { profile, signOut } = useAuth()
  const { refresh, setActiveTeam } = useTeam()
  const toast = useToast()
  const navigate = useNavigate()
  const initialInvite = pendingInvite.get()
  const [step, setStep] = useState<Step>(initialInvite ? 'join' : 'choose')

  async function finish(team: Team, msg: string) {
    pendingInvite.clear()
    setActiveTeam(team.id)
    await refresh()
    toast(msg)
    navigate('/equipa', { replace: true })
  }

  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <div className="min-h-dvh bg-surface px-5 pb-10 pt-[calc(env(safe-area-inset-top)+20px)]">
      <div className="mx-auto max-w-sm">
        <div className="mb-6 flex h-10 items-center justify-between">
          {step !== 'choose' || canGoBack ? (
            <button
              onClick={() => (step === 'choose' ? navigate(-1) : setStep('choose'))}
              className="grid size-10 place-items-center rounded-full bg-white shadow-sm"
              aria-label="Voltar"
            >
              <ArrowLeft className="size-5" />
            </button>
          ) : (
            <span />
          )}
          {!canGoBack && (
            <button onClick={signOut} className="flex items-center gap-1 text-sm font-medium text-neutral-500">
              <LogOut className="size-4" /> Sair
            </button>
          )}
        </div>

        {step === 'choose' && (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight">{firstName ? `Olá, ${firstName}!` : 'Bem-vindo!'}</h1>
            <p className="mt-1 text-neutral-500">Como quer começar?</p>
            <div className="mt-6 space-y-3">
              <ChoiceCard icon={Trophy} title="Criar uma equipa" text="Fica como treinador/admin e convida o plantel." onClick={() => setStep('create')} highlight />
              <ChoiceCard icon={Ticket} title="Entrar com código" text="Use o código de convite enviado pelo treinador." onClick={() => setStep('join')} />
            </div>
          </>
        )}

        {step === 'create' && <CreateTeam onDone={(t) => finish(t, 'Equipa criada! Agora convide o plantel.')} />}
        {step === 'join' && <JoinTeam initialCode={initialInvite ?? ''} onDone={(t) => finish(t, `Bem-vindo à ${t.name}!`)} />}
      </div>
    </div>
  )
}

function ChoiceCard({ icon: Icon, title, text, onClick, highlight }: { icon: typeof Trophy; title: string; text: string; onClick: () => void; highlight?: boolean }) {
  return (
    <button onClick={onClick} className="card flex w-full items-center gap-4 p-4 text-left transition active:scale-[.99]">
      <div className={`grid size-12 shrink-0 place-items-center rounded-2xl ${highlight ? 'bg-brand-gradient text-white' : 'bg-brand-50 text-brand-600'}`}>
        <Icon className="size-6" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="text-sm text-neutral-500">{text}</p>
      </div>
      <ChevronRight className="size-5 text-neutral-300" />
    </button>
  )
}

function CreateTeam({ onDone }: { onDone: (t: Team) => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) return setError('O nome deve ter pelo menos 2 caracteres.')
    setLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase.rpc('create_team', { p_name: name.trim() })
      if (error) throw error
      const team = data as Team
      if (file) {
        try {
          team.crest_url = await uploadCrest(team.id, file)
        } catch (err) {
          toast(`Equipa criada, mas o escudo falhou: ${friendlyError(err)}`, 'error')
        }
      }
      onDone(team)
    } catch (err) {
      setError(friendlyError(err))
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <h1 className="text-2xl font-extrabold tracking-tight">Criar equipa</h1>
      <p className="mt-1 text-neutral-500">Pode alterar estes dados mais tarde.</p>

      <div className="card mt-6 space-y-5 p-5">
        <div className="flex justify-center">
          <ImagePicker file={file} onChange={setFile} label="Escudo (opcional)" fallback={<Shield className="size-10 text-neutral-300" />} />
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-neutral-600">Nome da equipa</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Unidos FC" maxLength={60} required />
        </label>

        <div>
          <span className="mb-1 block text-sm font-medium text-neutral-600">Modalidade</span>
          <div className="flex gap-2">
            <span className="bg-brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white">⚽ Futebol</span>
            <span className="rounded-full bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-400">Mais em breve</span>
          </div>
        </div>

        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button className="btn-primary" disabled={loading}>
          {loading ? <Spinner /> : 'Criar equipa'}
        </button>
      </div>
    </form>
  )
}

function JoinTeam({ initialCode, onDone }: { initialCode: string; onDone: (t: Team) => void }) {
  const [code, setCode] = useState(initialCode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = normalizeCode(code)
    if (clean.length !== 8) return setError('O código tem 8 caracteres.')
    setLoading(true)
    setError(null)
    const { data, error } = await supabase.rpc('join_team', { p_code: clean })
    if (error) {
      setError(friendlyError(error))
      setLoading(false)
      return
    }
    onDone(data as Team)
  }

  return (
    <form onSubmit={submit}>
      <h1 className="text-2xl font-extrabold tracking-tight">Entrar numa equipa</h1>
      <p className="mt-1 text-neutral-500">Peça o código de convite ao treinador.</p>

      <div className="card mt-6 space-y-4 p-5">
        <input
          className="input text-center font-mono text-2xl font-bold uppercase tracking-[0.25em]"
          value={formatCode(normalizeCode(code))}
          onChange={(e) => setCode(normalizeCode(e.target.value))}
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          required
        />
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button className="btn-primary" disabled={loading}>
          {loading ? <Spinner /> : 'Entrar na equipa'}
        </button>
      </div>
    </form>
  )
}
