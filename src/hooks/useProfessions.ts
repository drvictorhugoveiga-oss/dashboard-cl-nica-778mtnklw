import { useState, useEffect, useCallback } from 'react'
import { getProfessions } from '@/services/professions'
import type { Profession } from '@/services/professions'
import { useRealtime } from '@/hooks/use-realtime'

/** Hook que lista as profissões, sempre atualizado (realtime). */
export function useProfessions() {
  const [professions, setProfessions] = useState<Profession[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    getProfessions()
      .then(setProfessions)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useRealtime('professions', load)

  const refresh = () => {
    getProfessions()
      .then(setProfessions)
      .catch(() => {})
  }

  return { professions, loading, refresh }
}
