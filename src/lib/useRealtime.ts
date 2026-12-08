import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

/**
 * Chama `onChange` (com debounce) quando há alterações nas tabelas da equipa,
 * e também quando a app volta a ficar visível (apanha DELETEs, que o Realtime não filtra).
 */
export function useTeamRealtime(key: string, teamId: string | undefined, tables: string[], onChange: () => void) {
  const cb = useRef(onChange)
  cb.current = onChange
  const tablesKey = tables.join(',')

  useEffect(() => {
    if (!teamId) return
    let timer: number | undefined
    const fire = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => cb.current(), 250)
    }
    const ch = supabase.channel(`${key}-${teamId}-${Math.random().toString(36).slice(2)}`)
    for (const table of tablesKey.split(',')) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `team_id=eq.${teamId}` }, fire)
    }
    ch.subscribe()

    const onVisible = () => document.visibilityState === 'visible' && fire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(ch)
    }
  }, [key, teamId, tablesKey])
}
