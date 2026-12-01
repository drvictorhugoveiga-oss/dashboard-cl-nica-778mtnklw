import { useState, useEffect, useMemo, useCallback } from 'react'
import { startOfMonth, endOfMonth, subMonths, eachMonthOfInterval } from 'date-fns'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import {
  getPresumptionRate,
  savePresumptionRate,
  DEFAULT_PRESUMPTION_RATE,
} from '@/services/presumption_rate'
import { computeLucroReal, computeLucroPresumido } from '@/lib/tax-regimes'

export type ViewType = 'general' | 'monthly'

export const MONTHS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

export function useFinancialData(month: number, year: number) {
  const [data, setData] = useState<{
    patients: any[]
    costs: any[]
    opCosts: any[]
    revenue: any[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [presumptionRate, setPresumptionRateState] = useState(DEFAULT_PRESUMPTION_RATE)
  const [savingRate, setSavingRate] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await pb.send('/backend/v1/financial-reports', { method: 'GET' })
      setData({
        patients: res.patients || [],
        costs: res.professional_costs || [],
        opCosts: res.operational_costs || [],
        revenue: res.revenue || [],
      })
    } catch (err) {
      setError(err as Error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    getPresumptionRate().then(setPresumptionRateState)
  }, [])

  const setPresumptionRate = useCallback(async (rate: number) => {
    setSavingRate(true)
    try {
      await savePresumptionRate(rate)
      setPresumptionRateState(rate)
    } catch (err) {
      console.error('Erro ao salvar percentual de presunção:', err)
      throw err
    } finally {
      setSavingRate(false)
    }
  }, [])

  useRealtime('revenue', fetchData)
  useRealtime('operational_costs', fetchData)
  useRealtime('professional_costs', fetchData)
  useRealtime('patients', fetchData)

  const computed = useMemo(() => {
    if (!data) return null

    const start = startOfMonth(new Date(year, month))
    const end = endOfMonth(new Date(year, month))

    const chartStart = startOfMonth(subMonths(new Date(year, month), 5))
    const months = eachMonthOfInterval({ start: chartStart, end })

    const isDateInMonth = (dateStr?: string) => {
      if (!dateStr) return false
      // Format can be YYYY-MM-DD or YYYY-MM-DD HH:mm:ss.sssZ or ISO string
      const cleaned = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0]
      const parts = cleaned.split('-')
      if (parts.length >= 2) {
        const itemYear = parseInt(parts[0], 10)
        const itemMonth = parseInt(parts[1], 10) - 1 // 0-indexed
        return itemYear === year && itemMonth === month
      }
      const d = new Date(dateStr)
      return !isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() === month
    }

    const filteredOpCosts = data.opCosts.filter((c) => isDateInMonth(c.date))
    const filteredProfCosts = data.costs.filter((c) => isDateInMonth(c.date))
    const filteredRevenue = data.revenue.filter((r) => isDateInMonth(r.date))

    // Patient details calculation for the selected month competence
    const patientDetails = data.patients
      .map((p) => {
        const plan = p.expand?.plan_id
        const pStart = p.contract_start ? new Date(p.contract_start.replace(' ', 'T')) : null
        const pEnd = p.contract_end ? new Date(p.contract_end.replace(' ', 'T')) : null

        // Patient was active during this target month
        const isActiveInPeriod =
          p.status !== 'inactive' && (!pStart || pStart <= end) && (!pEnd || pEnd >= start)

        // Contract newly initiated in this month or recurring plan price for active patient
        let gain = 0
        if (isActiveInPeriod && plan?.price) {
          gain = plan.price
        }

        // Professional costs associated to this patient's plan in this month
        // or general breakdown
        const loss = filteredProfCosts
          .filter((c) => (c.plan_id ? c.plan_id === plan?.id : false))
          .reduce((sum, c) => sum + (c.cost_per_month || c.cost_per_session || 0), 0)

        return {
          id: p.id,
          patientName: p.name,
          planName: plan?.name || 'Sem Plano',
          activeMonths: isActiveInPeriod ? 1 : 0,
          gain,
          loss,
          netProfit: gain - loss,
        }
      })
      .filter((p) => p.activeMonths > 0)
      .sort((a, b) => b.netProfit - a.netProfit)

    const revenueByCategoryMap = new Map<string, number>()
    filteredRevenue.forEach((r) => {
      const cat = r.category || 'Outros'
      revenueByCategoryMap.set(cat, (revenueByCategoryMap.get(cat) || 0) + r.value)
    })

    const colors = ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#ec4899', '#eab308']
    const profitPerPlan = Array.from(revenueByCategoryMap.entries()).map(([name, value], i) => ({
      name,
      value: Math.max(0, value),
      fill: colors[i % colors.length],
    }))

    const totalGains = filteredRevenue.reduce((sum, r) => sum + r.value, 0)
    const totalProfLosses = filteredProfCosts.reduce(
      (sum, c) => sum + (c.cost_per_month || c.cost_per_session || 0),
      0,
    )
    const totalOpLosses = filteredOpCosts.reduce((sum, c) => sum + c.cost_value, 0)
    const totalLosses = totalProfLosses + totalOpLosses

    // Impostos efetivamente lançados no mês = saídas operacionais com categoria "Impostos"
    const taxesPaid = filteredOpCosts
      .filter((c) => (c.category || '').trim().toLowerCase() === 'impostos')
      .reduce((sum, c) => sum + c.cost_value, 0)
    const otherOpCosts = totalOpLosses - taxesPaid

    const gainsVsLosses = [
      { name: 'Ganhos', value: totalGains, fill: '#22c55e' },
      { name: 'Perdas', value: totalLosses, fill: '#ef4444' },
    ]

    const general = {
      patientDetails,
      profitPerPlan,
      gainsVsLosses,
      totalRevenue: totalGains,
      totalCost: totalLosses,
      professionalCosts: totalProfLosses,
      operationalCosts: totalOpLosses,
      netMargin: totalGains > 0 ? ((totalGains - totalLosses) / totalGains) * 100 : 0,
      netProfit: totalGains - totalLosses,
    }

    // Lucro Real: receita − todos os custos − impostos efetivamente lançados no mês
    const lucroReal = computeLucroReal(totalGains, otherOpCosts, totalProfLosses, taxesPaid)
    // Lucro Presumido (simulação) com o percentual de presunção configurado
    const lucroPresumido = computeLucroPresumido(
      totalGains,
      otherOpCosts,
      totalProfLosses,
      presumptionRate,
    )

    // Monthly View Logic
    const monthlyData = months.map((m) => {
      const mStart = startOfMonth(m)
      const mEnd = endOfMonth(m)

      const isDateInTargetMonth = (dateStr?: string) => {
        if (!dateStr) return false
        const cleaned = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.split(' ')[0]
        const parts = cleaned.split('-')
        if (parts.length >= 2) {
          const itemYear = parseInt(parts[0], 10)
          const itemMonth = parseInt(parts[1], 10) - 1
          return itemYear === m.getFullYear() && itemMonth === m.getMonth()
        }
        const d = new Date(dateStr)
        return (
          !isNaN(d.getTime()) &&
          d.getFullYear() === m.getFullYear() &&
          d.getMonth() === m.getMonth()
        )
      }

      const mRevenue = data.revenue
        .filter((r) => isDateInTargetMonth(r.date))
        .reduce((sum, r) => sum + r.value, 0)

      const mOpCosts = data.opCosts
        .filter((c) => isDateInTargetMonth(c.date))
        .reduce((sum, c) => sum + c.cost_value, 0)

      const mProfCosts = data.costs
        .filter((c) => isDateInTargetMonth(c.date))
        .reduce((sum, c) => sum + (c.cost_per_month || c.cost_per_session || 0), 0)

      const mTotalCosts = mOpCosts + mProfCosts

      return {
        monthLabel: `${MONTHS[m.getMonth()]}/${m.getFullYear()}`,
        revenue: mRevenue,
        costs: mTotalCosts,
        net: mRevenue - mTotalCosts,
      }
    })

    const monthlyTotals = monthlyData.reduce(
      (acc, curr) => ({
        revenue: acc.revenue + curr.revenue,
        costs: acc.costs + curr.costs,
        net: acc.net + curr.net,
      }),
      { revenue: 0, costs: 0, net: 0 },
    )

    const monthly = {
      details: monthlyData,
      totalRevenue: monthlyTotals.revenue,
      totalCost: monthlyTotals.costs,
      netMargin: monthlyTotals.revenue > 0 ? (monthlyTotals.net / monthlyTotals.revenue) * 100 : 0,
      netProfit: monthlyTotals.net,
    }

    return {
      ...general,
      general,
      monthly,
      lucroReal,
      lucroPresumido,
      startDate: start,
      endDate: end,
    }
  }, [data, month, year, presumptionRate])

  return {
    computed,
    loading,
    error,
    refetch: fetchData,
    presumptionRate,
    setPresumptionRate,
    savingRate,
  }
}
