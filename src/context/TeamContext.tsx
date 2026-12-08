import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { Membership, Role, Team } from '../lib/types'
import { useAuth } from './AuthContext'

const ACTIVE_KEY = 'activeTeamId'

interface TeamState {
  memberships: Membership[]
  team: Team | null
  role: Role | null
  isAdmin: boolean
  loading: boolean
  refresh: () => Promise<Membership[]>
  setActiveTeam: (id: string) => void
}

const TeamContext = createContext<TeamState | null>(null)

export function TeamProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(ACTIVE_KEY))
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!userId) {
      setMemberships([])
      setLoading(false)
      return []
    }
    const { data, error } = await supabase
      .from('team_members')
      .select('role, team:teams(*)')
      .eq('user_id', userId)
      .order('joined_at', { ascending: true })
    if (error) console.error(error)
    const list = ((data ?? []) as unknown as Membership[]).filter((m) => m.team)
    setMemberships(list)
    setLoading(false)
    return list
  }, [userId])

  useEffect(() => {
    setLoading(true)
    refresh()
  }, [refresh])

  const setActiveTeam = useCallback((id: string) => {
    localStorage.setItem(ACTIVE_KEY, id)
    setActiveId(id)
  }, [])

  const value = useMemo<TeamState>(() => {
    const current = memberships.find((m) => m.team.id === activeId) ?? memberships[0] ?? null
    return {
      memberships,
      team: current?.team ?? null,
      role: current?.role ?? null,
      isAdmin: current?.role === 'admin',
      loading,
      refresh,
      setActiveTeam,
    }
  }, [memberships, activeId, loading, refresh, setActiveTeam])

  return <TeamContext.Provider value={value}>{children}</TeamContext.Provider>
}

export function useTeam() {
  const ctx = useContext(TeamContext)
  if (!ctx) throw new Error('useTeam fora do TeamProvider')
  return ctx
}
