import { useEffect, useRef } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import Header from './components/Header'
import BottomNav from './components/BottomNav'
import { Splash } from './components/Spinner'
import AuthPage, { RESET_PATH } from './pages/AuthPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import OnboardingPage from './pages/OnboardingPage'
import EquipaPage from './pages/EquipaPage'
import VestiarioPage from './pages/VestiarioPage'
import StatsPage from './pages/StatsPage'
import EventosPage from './pages/EventosPage'
import EventDetailPage from './pages/EventDetailPage'
import { useAuth } from './context/AuthContext'
import { useTeam } from './context/TeamContext'
import { useToast } from './context/ToastContext'
import { supabase, supabaseConfigured } from './lib/supabase'
import { pendingInvite } from './lib/invite'
import { friendlyError } from './lib/errors'
import type { Team } from './lib/types'

export default function App() {
  const { session, loading: authLoading } = useAuth()
  const { memberships, loading: teamLoading } = useTeam()
  const location = useLocation()

  // Guarda o código de um link /join/CODIGO para sobreviver ao login/registo
  useEffect(() => {
    const m = location.pathname.match(/^\/join\/([A-Za-z0-9-]+)/)
    if (m) pendingInvite.set(m[1])
  }, [location.pathname])

  if (!supabaseConfigured) return <SetupNotice />
  if (authLoading) return <Splash />
  if (location.pathname === RESET_PATH) return <ResetPasswordPage />
  if (!session) return <AuthPage />
  if (teamLoading) return <Splash />
  if (memberships.length === 0) return <OnboardingPage />

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/vestiario" element={<VestiarioPage />} />
        <Route path="/eventos" element={<EventosPage />} />
        <Route path="/eventos/:id" element={<EventDetailPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/equipa" element={<EquipaPage />} />
      </Route>
      <Route path="/nova-equipa" element={<OnboardingPage canGoBack />} />
      <Route path="/join/:code" element={<JoinFromLink />} />
      <Route path="*" element={<Navigate to="/eventos" replace />} />
    </Routes>
  )
}

function Shell() {
  return (
    <div className="min-h-dvh bg-surface">
      <Header />
      <main className="mx-auto max-w-md px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] pt-5">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}

// Utilizador já com equipa abre um link de convite: entra direto
function JoinFromLink() {
  const { code } = useParams()
  const { refresh, setActiveTeam } = useTeam()
  const toast = useToast()
  const navigate = useNavigate()
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    ;(async () => {
      const { data, error } = await supabase.rpc('join_team', { p_code: code ?? '' })
      pendingInvite.clear()
      if (error) {
        toast(friendlyError(error), 'error')
        return navigate('/equipa', { replace: true })
      }
      const team = data as Team
      setActiveTeam(team.id)
      await refresh()
      toast(`Está na ${team.name}!`)
      navigate('/equipa', { replace: true })
    })()
  }, [code, navigate, refresh, setActiveTeam, toast])

  return <Splash />
}

function SetupNotice() {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface p-6">
      <div className="card max-w-sm p-6 text-sm leading-relaxed">
        <h1 className="mb-2 text-lg font-bold">Falta configurar o Supabase</h1>
        <p className="text-neutral-600">
          Crie um ficheiro <code className="rounded bg-neutral-100 px-1">.env</code> na raiz com <code>VITE_SUPABASE_URL</code> e{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> (ver <code>.env.example</code>) e reinicie o servidor.
        </p>
      </div>
    </div>
  )
}
