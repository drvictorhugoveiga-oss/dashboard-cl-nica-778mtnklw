import pb from '@/lib/pocketbase/client'
import { format } from 'date-fns'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { PAYMENT_METHOD_OPTIONS } from '@/components/financas/RevenueDialog'

export interface ExportPeriod {
  start: Date
  end: Date
}

export interface FinanceExportData {
  revenues: Array<{
    id: string
    description: string
    value: number
    date: string
    category: string
    received_status: boolean
    payment_method?: string | ''
    installments?: number
    notes?: string
  }>
  operationalCosts: Array<{
    id: string
    name: string
    cost_value: number
    date: string
    category: string
    paid_status: boolean
    notes?: string
  }>
  professionalCosts: Array<{
    id: string
    professional_id: string
    cost_per_month: number
    date?: string
    description?: string
    category?: string
    paid_status: boolean
    notes?: string
    expand?: { professional_id?: { name?: string } }
  }>
}

const dateOnly = (iso?: string) => (iso ? iso.split(' ')[0].split('T')[0] : '')

const inPeriod = (iso?: string, p?: ExportPeriod) => {
  if (!p) return true
  const d = dateOnly(iso)
  if (!d) return false
  return d >= format(p.start, 'yyyy-MM-dd') && d <= format(p.end, 'yyyy-MM-dd')
}

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const paymentLabel = (method?: string | null, installments?: number) => {
  const base =
    PAYMENT_METHOD_OPTIONS.find((o) => o.value === method)?.label || (method ? String(method) : '')
  if (method?.startsWith('parcelado') && installments) return `${base} (${installments}x)`
  return base
}

export async function fetchFinanceExportData(period: ExportPeriod): Promise<FinanceExportData> {
  const [revenues, opCosts, profCosts] = (await Promise.all([
    pb.collection('revenue').getFullList({ sort: '-date,-created' }),
    pb.collection('operational_costs').getFullList({ sort: '-date' }),
    pb.collection('professional_costs').getFullList({ expand: 'professional_id', sort: '-date' }),
  ])) as unknown as [
    FinanceExportData['revenues'],
    FinanceExportData['operationalCosts'],
    FinanceExportData['professionalCosts'],
  ]

  const revenuesInPeriod = revenues.filter((r) => inPeriod(r.date, period))
  const opCostsInPeriod = opCosts.filter((c) => inPeriod(c.date, period))
  const profCostsInPeriod = profCosts.filter((c) => inPeriod(c.date, period))

  return {
    revenues: revenuesInPeriod,
    operationalCosts: opCostsInPeriod,
    professionalCosts: profCostsInPeriod,
  }
}

function computeTotals(data: FinanceExportData) {
  const totalRevenue = data.revenues.reduce((s, r) => s + (r.value || 0), 0)
  const totalOperational = data.operationalCosts.reduce((s, c) => s + (c.cost_value || 0), 0)
  const totalProfessional = data.professionalCosts.reduce((s, c) => s + (c.cost_per_month || 0), 0)
  // Discriminação de impostos: soma dos lançamentos com categoria "Impostos"
  // (podem vir dos dois tipos de saída), espelhando o card "Total em Impostos" da aba.
  const totalTaxes = [...data.operationalCosts, ...data.professionalCosts]
    .filter((c) => (c.category || '') === 'Impostos')
    .reduce(
      (s, c) =>
        s +
        ('cost_value' in c
          ? c.cost_value || 0
          : (c as { cost_per_month?: number }).cost_per_month || 0),
      0,
    )
  return {
    totalRevenue,
    totalOperational,
    totalProfessional,
    totalTaxes,
    balance: totalRevenue - totalOperational - totalProfessional,
  }
}

function safeName(text: string) {
  return text.replace(/[^\w\s-]/g, '').replace(/\s+/g, '_')
}

type SaidasRow = {
  Data: string
  Tipo: 'Operacional' | 'Funcionário'
  Descrição: string
  Profissional: string
  Categoria: string
  'Valor (R$)': number
  Status: string
  Observações: string
}

function buildSaidasRows(data: FinanceExportData): SaidasRow[] {
  // Saídas unificadas: operacionais (Tipo "Operacional") + profissionais (Tipo "Funcionário").
  return [
    ...data.operationalCosts.map((c) => ({
      Data: dateOnly(c.date) ? format(new Date(dateOnly(c.date) + 'T12:00:00'), 'dd/MM/yyyy') : '',
      Tipo: 'Operacional' as const,
      Descrição: c.name || '',
      Profissional: '',
      Categoria: c.category || '',
      'Valor (R$)': Number(c.cost_value || 0),
      Status: c.paid_status ? 'Pago' : 'Pendente',
      Observações: c.notes || '',
    })),
    ...data.professionalCosts.map((c) => ({
      Data: dateOnly(c.date) ? format(new Date(dateOnly(c.date) + 'T12:00:00'), 'dd/MM/yyyy') : '',
      Tipo: 'Funcionário' as const,
      Descrição: c.description || '',
      Profissional: c.expand?.professional_id?.name || 'Desconhecido',
      Categoria: c.category || '',
      'Valor (R$)': Number(c.cost_per_month || 0),
      Status: c.paid_status ? 'Pago' : 'Pendente',
      Observações: c.notes || '',
    })),
  ].sort((a, b) => (a.Data < b.Data ? 1 : a.Data > b.Data ? -1 : 0))
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportToXlsx(data: FinanceExportData, period: ExportPeriod) {
  const totals = computeTotals(data)

  const revenueRows = data.revenues.map((r) => ({
    Data: dateOnly(r.date) ? format(new Date(dateOnly(r.date) + 'T12:00:00'), 'dd/MM/yyyy') : '',
    Descrição: r.description || '',
    Categoria: r.category || '',
    'Forma de pagamento': paymentLabel(r.payment_method, r.installments) || '—',
    'Valor (R$)': Number(r.value || 0),
    Status: r.received_status ? 'Recebido' : 'Pendente',
    Observações: r.notes || '',
  }))

  const saidasRows = buildSaidasRows(data)

  const summary = [
    { Seção: 'Entradas', 'Valor (R$)': totals.totalRevenue },
    { Seção: 'Saídas — Custos Operacionais', 'Valor (R$)': totals.totalOperational },
    { Seção: 'Saídas — Custos de Profissionais', 'Valor (R$)': totals.totalProfessional },
    { Seção: 'Saídas — Impostos (discriminação)', 'Valor (R$)': totals.totalTaxes },
    { Seção: 'Saídas — Total', 'Valor (R$)': totals.totalOperational + totals.totalProfessional },
    { Seção: 'Saldo (Entradas - Saídas)', 'Valor (R$)': totals.balance },
  ]

  const wb = XLSX.utils.book_new()

  const summarySheet = XLSX.utils.json_to_sheet(summary)
  summarySheet['!cols'] = [{ wch: 32 }, { wch: 18 }]
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Resumo')

  const revenueSheet = XLSX.utils.json_to_sheet(
    revenueRows.length
      ? revenueRows
      : [
          {
            Data: '',
            Descrição: 'Nenhum registro no período',
            Categoria: '',
            'Forma de pagamento': '',
            'Valor (R$)': 0,
            Status: '',
            Observações: '',
          },
        ],
  )
  revenueSheet['!cols'] = [
    { wch: 12 },
    { wch: 36 },
    { wch: 14 },
    { wch: 30 },
    { wch: 14 },
    { wch: 12 },
  ]
  XLSX.utils.book_append_sheet(wb, revenueSheet, 'Entradas')

  const saidasSheet = XLSX.utils.json_to_sheet(
    saidasRows.length
      ? saidasRows
      : [
          {
            Data: '',
            Tipo: '',
            Descrição: 'Nenhum registro no período',
            Profissional: '',
            Categoria: '',
            'Valor (R$)': 0,
            Status: '',
            Observações: '',
          },
        ],
  )
  saidasSheet['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 36 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 30 },
  ]
  XLSX.utils.book_append_sheet(wb, saidasSheet, 'Saídas')

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  download(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `financas_${format(period.start, 'yyyyMMdd')}_${format(period.end, 'yyyyMMdd')}.xlsx`,
  )
}

export function exportToPdf(data: FinanceExportData, period: ExportPeriod) {
  const totals = computeTotals(data)
  const saidasRows = buildSaidasRows(data)
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  doc.setFontSize(16)
  doc.text('Relatório Financeiro', pageWidth / 2, 40, { align: 'center' })
  doc.setFontSize(10)
  doc.text(
    `Período: ${format(period.start, 'dd/MM/yyyy')} a ${format(period.end, 'dd/MM/yyyy')}`,
    pageWidth / 2,
    56,
    { align: 'center' },
  )
  doc.text(`Gerado em ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, pageWidth / 2, 70, {
    align: 'center',
  })

  autoTable(doc, {
    startY: 92,
    head: [['Resumo', 'Valor']],
    body: [
      ['Total de Entradas', fmtBRL(totals.totalRevenue)],
      ['Saídas — Custos Operacionais', fmtBRL(totals.totalOperational)],
      ['Saídas — Custos de Profissionais', fmtBRL(totals.totalProfessional)],
      ['Saídas — Impostos (discriminação)', fmtBRL(totals.totalTaxes)],
      ['Saídas — Total', fmtBRL(totals.totalOperational + totals.totalProfessional)],
      ['Saldo (Entradas - Saídas)', fmtBRL(totals.balance)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [41, 128, 185] },
    styles: { fontSize: 9 },
  })

  autoTable(doc, {
    head: [['Data', 'Descrição', 'Categoria', 'Forma de pagamento', 'Valor', 'Status']],
    body: data.revenues.length
      ? data.revenues.map((r) => [
          dateOnly(r.date) ? format(new Date(dateOnly(r.date) + 'T12:00:00'), 'dd/MM/yyyy') : '',
          r.description || '',
          r.category || '',
          paymentLabel(r.payment_method, r.installments) || '—',
          fmtBRL(r.value || 0),
          r.received_status ? 'Recebido' : 'Pendente',
          r.notes || '',
        ])
      : [['', 'Nenhum registro no período', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [39, 174, 96] },
    styles: { fontSize: 8 },
  })

  autoTable(doc, {
    head: [
      ['Data', 'Tipo', 'Descrição', 'Profissional', 'Categoria', 'Valor', 'Status', 'Observações'],
    ],
    body: saidasRows.length
      ? saidasRows.map((r) => [
          r.Data,
          r.Tipo,
          r.Descrição,
          r.Profissional,
          r.Categoria,
          fmtBRL(r['Valor (R$)']),
          r.Status,
          r.Observações,
        ])
      : [['', '', 'Nenhum registro no período', '', '', '', '', '']],
    theme: 'striped',
    headStyles: { fillColor: [230, 126, 34] },
    styles: { fontSize: 8 },
  })

  const filename = `financas_${safeName(format(period.start, 'dd-MM-yyyy'))}_${safeName(
    format(period.end, 'dd-MM-yyyy'),
  )}.pdf`
  doc.save(filename)
}
