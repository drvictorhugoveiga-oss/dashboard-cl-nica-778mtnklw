import { useState, useEffect, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useAuth } from '@/hooks/use-auth'
import {
  differenceInYears,
  format,
  startOfMonth,
  subMonths,
  eachMonthOfInterval,
  endOfMonth,
} from 'date-fns'
import { getPresumptionRate, DEFAULT_PRESUMPTION_RATE } from '@/services/presumption_rate'
import { computeLucroReal, computeLucroPresumido } from '@/lib/tax-regimes'

export interface PlanStats {
  plan: string
  count: number
  revenue: number
}

export interface Birthday {
  id: string
  name: string
  date: string
  plan: string
  isCurrentMonth: boolean
  day: number
}

export interface ExpiringContract {
  id: string
  name: string
  days: number
  planId: string
  endDate: string
  status: 'overdue' | 'expiring'
  rawDays: number
}

export interface Reminder {
  id: string
  title: string
  scheduled_date: string
  type: string
  patient_name?: string
}

export interface PlanStatusItem {
  planId: string
  plan: string
  price: number
  durationMonths: number
  status: 'quite' | 'faltam' | 'sem-lancamentos'
  missingInstallments: number
  paidInstallments: number
  totalInstallments: number
}

export interface PlanPatientRow {
  patientId: string
  patientName: string
  status: 'quite' | 'faltam' | 'sem-lancamentos'
  paidInstallments: number
  missingInstallments: number
  totalInstallments: number
}

export interface ActivePlanRow extends PlanStatusItem {
  count: number
  patients: PlanPatientRow[]
}

export interface DashboardData {
  grossRevenue: number
  professionalCosts: number
  operationalCosts: number
  netMargin: number
  netProfit: number
  totalPatients: number
  patientsByPlan: PlanStats[]
  birthdays: Birthday[]
  expiring: ExpiringContract[]
  pendingReminders: Reminder[]
  genderDistribution: { name: string; value: number; fill: string }[]
  ageDistribution: { name: string; count: number; fill: string }[]
  financialTimeline: { month: string; revenue: number; costs: number }[]
  monthlyConsultations: number
  consultationsByProfessional: { name: string; count: number }[]
  activePlans: ActivePlanRow[]
  lucroReal: ReturnType<typeof computeLucroReal>
  lucroPresumido: ReturnType<typeof computeLucroPresumido>
}

interface RevenueLike {
  patient_id?: string
  installments?: number
  received_status?: boolean
}

/**
 * Calcula o status de pagamento dos planos ativos, por PACIENTE:
 * total de parcelas = installments da receita (inclui as parcelas futuras criadas
 * automaticamente, que nascem pendentes), pagas = parcelas recebidas,
 * faltam = total - pagas. Cada paciente vira uma linha do card.
 */
export function computeActivePlans(
  plans: { id: string; name?: string }[],
  activePatients: { id: string; name?: string; plan_id?: string }[],
  revenues: RevenueLike[],
): ActivePlanRow[] {
  return plans
    .map((plan) => {
      const planPatients = activePatients.filter((p) => p.plan_id === plan.id)

      const patientRows: PlanPatientRow[] = planPatients.map((p) => {
        const patientRevenues = revenues.filter((r) => r.patient_id === p.id)
        const paid = patientRevenues.filter((r) => r.received_status).length
        const pending = patientRevenues.length - paid
        const total = patientRevenues.reduce((max, r) => Math.max(max, r.installments || 1), 0)
        const missing = Math.max(total - paid, pending)

        const status: PlanPatientRow['status'] =
          patientRevenues.length === 0 ? 'sem-lancamentos' : missing > 0 ? 'faltam' : 'quite'

        return {
          patientId: p.id,
          patientName: p.name || 'Sem nome',
          status,
          paidInstallments: paid,
          missingInstallments: missing,
          totalInstallments: total,
        }
      })

      const missingInstallments = patientRows.reduce((s, r) => s + r.missingInstallments, 0)
      const paidInstallments = patientRows.reduce((s, r) => s + r.paidInstallments, 0)
      const totalInstallments = patientRows.reduce((s, r) => s + r.totalInstallments, 0)

      const status: PlanStatusItem['status'] =
        patientRows.length === 0 || patientRows.every((r) => r.status === 'sem-lancamentos')
          ? 'sem-lancamentos'
          : missingInstallments > 0
            ? 'faltam'
            : 'quite'

      return {
        planId: plan.id,
        plan: plan.name || 'Sem nome',
        count: planPatients.length,
        price: 0,
        durationMonths: 0,
        status,
        missingInstallments,
        paidInstallments,
        totalInstallments,
        patients: patientRows.sort((a, b) => a.patientName.localeCompare(b.patientName, 'pt-BR')),
      }
    })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
}

export function useDashboardData() {
  const { usuario } = useAuth()
  const isAdmin = usuario?.role === 'admin' || usuario?.role_name === 'admin'
  const [data, setData] = useState<DashboardData>({
    grossRevenue: 0,
    professionalCosts: 0,
    operationalCosts: 0,
    netMargin: 0,
    netProfit: 0,
    totalPatients: 0,
    patientsByPlan: [],
    activePlans: [],
    birthdays: [],
    expiring: [],
    pendingReminders: [],
    genderDistribution: [],
    ageDistribution: [],
    financialTimeline: [],
    monthlyConsultations: 0,
    consultationsByProfessional: [],
    lucroReal: {
      grossRevenue: 0,
      totalCosts: 0,
      taxesPaid: 0,
      realProfit: 0,
    },
    lucroPresumido: {
      grossRevenue: 0,
      totalCosts: 0,
      presumptionRate: DEFAULT_PRESUMPTION_RATE,
      taxableBase: 0,
      irpj: 0,
      csll: 0,
      totalPresumedTaxes: 0,
      presumedProfit: 0,
    },
  })
  const [isLoading, setIsLoading] = useState(true)
  const [presumptionRate, setPresumptionRateState] = useState(DEFAULT_PRESUMPTION_RATE)
  const { toast } = useToast()

  const fetchData = useCallback(async () => {
    try {
      const rate = await getPresumptionRate()
      setPresumptionRateState(rate)
      let costsPromise = Promise.resolve<any[]>([])
      let opCostsPromise = Promise.resolve<any[]>([])
      let revenuePromise = Promise.resolve<any[]>([])

      if (isAdmin) {
        costsPromise = pb
          .collection('professional_costs')
          .getFullList({ expand: 'professional_id,plan_id' })
        opCostsPromise = pb.collection('operational_costs').getFullList()
        revenuePromise = pb.collection('revenue').getFullList()
      }

      const thisMonth = new Date()
      thisMonth.setDate(1)
      thisMonth.setHours(0, 0, 0, 0)
      const thisMonthStr = thisMonth.toISOString().replace('T', ' ')

      const [patients, costs, plans, opCosts, revenues, reminders, notes] = await Promise.all([
        pb.collection('patients').getFullList({ expand: 'plan_id', sort: '-created' }),
        costsPromise,
        pb.collection('plans').getFullList(),
        opCostsPromise,
        revenuePromise,
        pb.collection('reminders').getFullList({
          filter: 'status = "pending"',
          expand: 'patient_id',
          sort: 'scheduled_date',
        }),
        pb.collection('patient_notes').getFullList({
          filter: `created >= "${thisMonthStr}"`,
          expand: 'professional_id',
        }),
      ])

      const activePatients = patients.filter((p) => p.status !== 'inactive')

      const today = new Date()
      const currentMonth = today.getMonth()
      const currentYear = today.getFullYear()

      const isDateInCurrentMonth = (dateStr?: string) => {
        if (!dateStr) return false
        const cleaned = dateStr.split(' ')[0]
        const parts = cleaned.split('-')
        if (parts.length >= 2) {
          const itemYear = parseInt(parts[0], 10)
          const itemMonth = parseInt(parts[1], 10) - 1
          return itemYear === currentYear && itemMonth === currentMonth
        }
        const d = new Date(dateStr.replace(' ', 'T'))
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear
      }

      const thisMonthRevenue = revenues
        .filter((r) => isDateInCurrentMonth(r.date))
        .reduce((sum, r) => sum + r.value, 0)

      const thisMonthProfCosts = costs
        .filter((c) => isDateInCurrentMonth(c.date))
        .reduce((sum, c) => sum + (c.cost_per_month || c.cost_per_session || 0), 0)

      const thisMonthOpCosts = opCosts
        .filter((c) => isDateInCurrentMonth(c.date))
        .reduce((sum, c) => sum + c.cost_value, 0)

      const grossRevenue = thisMonthRevenue
      const professionalCosts = thisMonthProfCosts

      const netProfit = grossRevenue - professionalCosts - thisMonthOpCosts
      const netMargin = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0

      // Impostos efetivamente lançados no mês = saídas operacionais com categoria "Impostos"
      const taxesPaid = opCosts
        .filter((c) => isDateInCurrentMonth(c.date))
        .filter((c) => (c.category || '').trim().toLowerCase() === 'impostos')
        .reduce((sum, c) => sum + c.cost_value, 0)

      const lucroReal = computeLucroReal(
        grossRevenue,
        thisMonthOpCosts - taxesPaid,
        professionalCosts,
        taxesPaid,
      )
      const lucroPresumido = computeLucroPresumido(
        grossRevenue,
        thisMonthOpCosts - taxesPaid,
        professionalCosts,
        rate,
      )

      const activePlans = computeActivePlans(plans, activePatients, revenues)

      const planStats = plans
        .map((plan) => {
          const planPatients = activePatients.filter((p) => p.plan_id === plan.id)
          const newPatientsThisMonth = planPatients.filter((p) => {
            if (!p.contract_start) return false
            const d = new Date(p.contract_start.replace(' ', 'T'))
            return d.getMonth() === currentMonth && d.getFullYear() === currentYear
          })
          return {
            plan: plan.name,
            count: planPatients.length,
            revenue: newPatientsThisMonth.length * (plan.price || 0),
          }
        })
        .filter((p) => p.count > 0)
        .sort((a, b) => b.count - a.count)

      const genderCounts = { male: 0, female: 0, other: 0 }
      activePatients.forEach((p) => {
        if (p.gender === 'male') genderCounts.male++
        else if (p.gender === 'female') genderCounts.female++
        else if (p.gender === 'other') genderCounts.other++
      })
      const genderDistribution = [
        { name: 'Masculino', value: genderCounts.male, fill: '#3b82f6' },
        { name: 'Feminino', value: genderCounts.female, fill: '#ec4899' },
        { name: 'Outros', value: genderCounts.other, fill: '#a855f7' },
      ].filter((x) => x.value > 0)

      const ageGroups = { '0-18': 0, '19-35': 0, '36-50': 0, '51+': 0 }
      activePatients.forEach((p) => {
        if (p.birth_date) {
          const age = differenceInYears(new Date(), new Date(p.birth_date))
          if (age <= 18) ageGroups['0-18']++
          else if (age <= 35) ageGroups['19-35']++
          else if (age <= 50) ageGroups['36-50']++
          else ageGroups['51+']++
        }
      })
      const ageDistribution = Object.entries(ageGroups).map(([name, count]) => ({
        name,
        count,
        fill: '#8b5cf6',
      }))

      const start = startOfMonth(subMonths(new Date(), 5))
      const end = endOfMonth(new Date())
      const months = eachMonthOfInterval({ start, end })
      const financialTimeline = months.map((m) => {
        const mStart = startOfMonth(m)
        const mEnd = endOfMonth(m)

        const isDateInIntervalMonth = (dateStr?: string) => {
          if (!dateStr) return false
          const cleaned = dateStr.split(' ')[0]
          const parts = cleaned.split('-')
          if (parts.length >= 2) {
            const itemYear = parseInt(parts[0], 10)
            const itemMonth = parseInt(parts[1], 10) - 1
            return itemYear === m.getFullYear() && itemMonth === m.getMonth()
          }
          const d = new Date(dateStr.replace(' ', 'T'))
          return d >= mStart && d <= mEnd
        }

        const mRev = revenues
          .filter((r) => isDateInIntervalMonth(r.date))
          .reduce((sum, r) => sum + r.value, 0)

        const mProfCost = costs
          .filter((c) => isDateInIntervalMonth(c.date))
          .reduce((sum, c) => sum + (c.cost_per_month || c.cost_per_session || 0), 0)

        const mOpCost = opCosts
          .filter((c) => isDateInIntervalMonth(c.date))
          .reduce((s, c) => s + c.cost_value, 0)

        return {
          month: format(m, 'MMM/yy'),
          revenue: mRev,
          costs: mProfCost + mOpCost,
        }
      })

      const todayZero = new Date()
      todayZero.setHours(0, 0, 0, 0)
      const in30Days = new Date(todayZero)
      in30Days.setDate(todayZero.getDate() + 30)

      const birthdays = patients
        .filter((p) => {
          if (!p.birth_date) return false
          const [year, month, day] = p.birth_date.split(' ')[0].split('-')
          return parseInt(month, 10) - 1 === currentMonth
        })
        .map((p) => {
          const [year, month, day] = p.birth_date!.split(' ')[0].split('-')
          const d = new Date(todayZero.getFullYear(), parseInt(month, 10) - 1, parseInt(day, 10))
          return {
            id: p.id,
            name: p.name,
            date: format(d, 'dd/MM'),
            plan: p.expand?.plan_id?.name || 'Sem plano',
            isCurrentMonth: true,
            day: d.getDate(),
          }
        })
        .sort((a, b) => a.day - b.day)

      const expiring = activePatients
        .filter((p) => {
          if (!p.contract_end) return false
          const end = new Date(p.contract_end)
          return end <= in30Days
        })
        .map((p) => {
          const end = new Date(p.contract_end)
          const diffDays = Math.ceil((end.getTime() - todayZero.getTime()) / (1000 * 60 * 60 * 24))
          return {
            id: p.id,
            name: p.name,
            days: Math.abs(diffDays),
            planId: p.plan_id,
            endDate: format(end, 'dd/MM/yyyy'),
            status: diffDays < 0 ? ('overdue' as const) : ('expiring' as const),
            rawDays: diffDays,
          }
        })
        .sort((a, b) => a.rawDays - b.rawDays)

      const pendingReminders = reminders.map((r) => ({
        id: r.id,
        title: r.title,
        scheduled_date: r.scheduled_date,
        type: r.type,
        patient_name: r.expand?.patient_id?.name,
      }))

      const monthlyConsultations = notes.length
      const professionalCounts: Record<string, number> = {}
      const professionalNames: Record<string, string> = {}

      notes.forEach((note) => {
        const profId = note.professional_id
        professionalCounts[profId] = (professionalCounts[profId] || 0) + 1
        if (note.expand?.professional_id) {
          professionalNames[profId] = note.expand.professional_id.name
        }
      })

      const consultationsByProfessional = Object.keys(professionalCounts)
        .map((profId) => ({
          name: professionalNames[profId] || 'Desconhecido',
          count: professionalCounts[profId],
        }))
        .sort((a, b) => b.count - a.count)

      setData({
        grossRevenue,
        professionalCosts,
        operationalCosts: thisMonthOpCosts,
        netMargin,
        netProfit,
        totalPatients: activePatients.length,
        patientsByPlan: planStats,
        birthdays,
        expiring,
        pendingReminders,
        genderDistribution,
        ageDistribution,
        financialTimeline,
        monthlyConsultations,
        consultationsByProfessional,
        activePlans,
        lucroReal,
        lucroPresumido,
      })
    } catch (err) {
      console.error(err)
      toast({
        variant: 'destructive',
        title: 'Erro',
        description: 'Erro ao carregar dados do dashboard',
      })
    } finally {
      setIsLoading(false)
    }
  }, [toast, isAdmin])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useRealtime('patients', fetchData)
  useRealtime('reminders', fetchData)
  useRealtime('patient_notes', fetchData)
  useRealtime('plans', fetchData)
  useRealtime('professional_costs', fetchData, isAdmin)
  useRealtime('operational_costs', fetchData, isAdmin)
  useRealtime('revenue', fetchData, isAdmin)

  const handleRenew = async (patientId: string, planId: string) => {
    try {
      const plan = await pb.collection('plans').getOne(planId)
      const patient = await pb.collection('patients').getOne(patientId)

      let startDate = new Date()
      if (patient.contract_end) {
        const end = new Date(patient.contract_end)
        if (end > startDate) startDate = end
      }

      const newEnd = new Date(startDate)
      newEnd.setMonth(newEnd.getMonth() + (plan.duration_months || 1))

      await pb.collection('patients').update(patientId, {
        contract_end: newEnd.toISOString(),
      })

      toast({ title: 'Contrato Renovado', description: 'A renovação foi aplicada com sucesso.' })
      fetchData()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Erro na renovação',
        description: getErrorMessage(error),
      })
    }
  }

  return { data, isLoading, handleRenew }
}
