import { addMonths } from 'date-fns'
import pb from '@/lib/pocketbase/client'

export interface InstallmentRecord {
  description: string
  value: number
  date: string
  category: string
  received_status: boolean
  payment_method: string
  installments: number
  installment_no: number
  group_id: string
  patient_id?: string
  notes: string
}

/**
 * Gera o ID do grupo de parcelas (todas as parcelas de um lançamento
 * parcelado compartilham o mesmo group_id).
 */
export function newGroupId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `grp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** Um lançamento é parte de um grupo parcelado quando tem mais de 1 parcela. */
export function isInstallmentRow(item?: { installments?: number | null } | null): boolean {
  return (Number(item?.installments) || 1) > 1
}

export function formatYMD(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Monta o restante das parcelas (2..n) de um lançamento parcelado, uma por mês
 * (competência mensal: cada parcela no seu mês, sem somar em meses anteriores).
 * Todas nascem PENDENTES — o usuário marca como recebido quando recebe.
 * O valor digitado no formulário é o valor DE CADA PARCELA (padrão do app).
 */
export function buildSubsequentInstallments(params: {
  groupId: string
  total: number
  first: {
    description: string
    value: number
    date: string // yyyy-MM-dd
    category: string
    payment_method: string
    patient_id?: string
    notes: string
  }
}): InstallmentRecord[] {
  const n = Math.max(2, Math.round(params.total))
  const [y, m, d] = params.first.date.split('-').map((v) => parseInt(v, 10))
  const first = new Date(y, (m || 1) - 1, d || 1)

  const records: InstallmentRecord[] = []
  for (let i = 2; i <= n; i++) {
    const monthDate = addMonths(first, i - 1)
    records.push({
      description: `${params.first.description} (${i}/${n})`,
      value: params.first.value,
      date: formatYMD(monthDate),
      category: params.first.category,
      received_status: false,
      payment_method: params.first.payment_method,
      installments: n,
      installment_no: i,
      group_id: params.groupId,
      patient_id: params.first.patient_id,
      notes: params.first.notes,
    })
  }
  return records
}

/**
 * Cria automaticamente as parcelas subsequentes (meses seguintes) de um
 * lançamento parcelado, todas como ENTRADA PENDENTE do mesmo grupo.
 */
export async function createSubsequentInstallments(params: {
  group: { id: string; group_id?: string; total: number }
  first: {
    description: string
    value: number
    date: string
    category: string
    payment_method: string
    patient_id?: string
    notes: string
  }
}): Promise<number> {
  const records = buildSubsequentInstallments({
    groupId: params.group.group_id || params.group.id,
    total: params.group.total,
    first: params.first,
  })

  let created = 0
  for (const record of records) {
    const { patient_id, ...data } = record
    await pb.collection('revenue').create({
      ...data,
      ...(patient_id ? { patient_id } : {}),
    })
    created++
  }
  return created
}
