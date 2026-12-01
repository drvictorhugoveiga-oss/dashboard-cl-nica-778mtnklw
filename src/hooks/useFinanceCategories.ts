import { useState, useEffect, useMemo } from 'react'
import { getFinanceCategories } from '@/services/finance_categories'
import type { FinanceCategory } from '@/services/finance_categories'
import { useRealtime } from '@/hooks/use-realtime'

/** Hook que lista as categorias financeiras, sempre atualizado (realtime). */
export function useFinanceCategories() {
  const [categories, setCategories] = useState<FinanceCategory[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => {
    getFinanceCategories()
      .then(setCategories)
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  useRealtime('finance_categories', load)

  const byKind = useMemo(() => {
    return {
      revenue: categories.filter((c) => c.kind === 'revenue'),
      operational: categories.filter((c) => c.kind === 'operational'),
      professional: categories.filter((c) => c.kind === 'professional'),
    }
  }, [categories])

  const refresh = () => {
    getFinanceCategories()
      .then(setCategories)
      .catch(() => {})
  }

  return { categories, byKind, loading, refresh }
}
