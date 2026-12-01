import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import pb from '@/lib/pocketbase/client'
import { useToast } from '@/hooks/use-toast'
import { useFinanceCategories } from '@/hooks/useFinanceCategories'
import { createSubsequentInstallments } from '@/lib/installments'
import type { PaymentMethod, Revenue } from '@/services/revenue'

export const PAYMENT_METHOD_OPTIONS: {
  value: PaymentMethod
  label: string
  installmentLabel: string
}[] = [
  {
    value: 'avista_pix',
    label: 'Pagamento à vista/PIX',
    installmentLabel: 'PIX',
  },
  {
    value: 'parcelado_cartao',
    label: 'Pagamento parcelado — Cartão',
    installmentLabel: 'Cartão',
  },
  {
    value: 'parcelado_pix',
    label: 'Pagamento parcelado — PIX',
    installmentLabel: 'PIX parcelado',
  },
]

export const paymentMethodLabel = (method?: string | null) =>
  PAYMENT_METHOD_OPTIONS.find((o) => o.value === method)?.label || ''

interface PatientOption {
  id: string
  name: string
}

export function RevenueDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: any
}) {
  const [formData, setFormData] = useState({
    description: '',
    value: '',
    date: '',
    category: 'Consultas',
    received_status: false,
    payment_method: '' as PaymentMethod | '',
    installments: '',
    patient_id: '',
    notes: '',
  })
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [loading, setLoading] = useState(false)
  const [installmentsError, setInstallmentsError] = useState('')
  const { toast } = useToast()
  const { byKind } = useFinanceCategories()
  const isEditing = !!item
  // Em edição: só permite dividir em parcelas se o lançamento ainda for único (1/1).
  // Grupos que já possuem parcelas subsequentes não são re-divididos.
  const canSplitInEdit =
    isEditing && (Number(item?.installments) || 1) <= 1 && (Number(item?.installment_no) || 1) <= 1
  const splitAllowed = !isEditing || canSplitInEdit

  // Opções vindas da coleção de categorias (admin gerencia pelo botão "Categorias").
  // Se o lançamento em edição usa uma categoria que saiu da lista, ela é mantida como opção
  // para não perder a informação histórica.
  const categoryOptions = byKind.revenue.map((c) => c.name)
  if (item?.category && !categoryOptions.includes(item.category)) {
    categoryOptions.unshift(item.category)
  }
  if (categoryOptions.length === 0) categoryOptions.push('Outros')

  const isParcelado =
    splitAllowed &&
    (formData.payment_method === 'parcelado_cartao' || formData.payment_method === 'parcelado_pix')
  const isPlanCategory = formData.category === 'Planos'

  useEffect(() => {
    if (!open) return
    if (item) {
      setFormData({
        description: item.description || '',
        value: item.value?.toString() || '',
        date: item.date ? item.date.split(' ')[0].split('T')[0] : '',
        category: item.category || 'Consultas',
        received_status: !!item.received_status,
        payment_method: (item.payment_method as PaymentMethod) || '',
        installments: item.installments ? String(item.installments) : '',
        patient_id: item.patient_id || '',
        notes: item.notes || '',
      })
    } else {
      setFormData({
        description: '',
        value: '',
        date: new Date().toISOString().split('T')[0],
        category: 'Consultas',
        received_status: false,
        payment_method: '',
        installments: '',
        patient_id: '',
        notes: '',
      })
    }
    setInstallmentsError('')
  }, [item, open])

  // Pacientes com plano ativo, para vincular a receita ao plano do paciente
  useEffect(() => {
    if (!open || !isPlanCategory) return
    let cancelled = false
    pb.collection('patients')
      .getFullList({
        filter: 'status = "active" && plan_id != ""',
        sort: 'name',
      })
      .then((res) => {
        if (!cancelled) setPatients(res.map((p) => ({ id: p.id, name: p.name })))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open, isPlanCategory])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isParcelado) {
      const n = parseInt(formData.installments, 10)
      if (!formData.installments || isNaN(n) || n < 1) {
        setInstallmentsError('Informe em quantas vezes (mínimo 1)')
        return
      }
    }
    setInstallmentsError('')

    setLoading(true)
    try {
      const shouldSplit = splitAllowed && isParcelado && parseInt(formData.installments, 10) > 1

      const data: Record<string, any> = {
        description: formData.description,
        value: parseFloat(formData.value),
        date: formData.date,
        category: formData.category,
        received_status: formData.received_status,
      }
      if (formData.payment_method) {
        data.payment_method = formData.payment_method
        // Parcelado guarda o nº total de parcelas; à vista fica como 1.
        data.installments = shouldSplit ? parseInt(formData.installments, 10) : 1
      }
      if (isPlanCategory && formData.patient_id) {
        data.patient_id = formData.patient_id
      }
      data.notes = formData.notes

      if (item) {
        await pb.collection('revenue').update(item.id, data)
        if (shouldSplit) {
          // Lançamento único virou parcelado: cria as parcelas dos meses seguintes.
          await createSubsequentInstallments({
            group: {
              id: item.id,
              group_id: item.group_id || item.id,
              total: parseInt(formData.installments, 10),
            },
            first: {
              value: data.value,
              date: data.date,
              description: formData.description,
              category: formData.category,
              payment_method: formData.payment_method as PaymentMethod,
              patient_id: isPlanCategory ? formData.patient_id : '',
              notes: formData.notes || '',
            },
          })
        }
        toast({ title: 'Atualizado com sucesso' })
      } else {
        const created = (await pb.collection('revenue').create(data)) as Revenue
        if (shouldSplit) {
          // Entrada parcelada: cria automaticamente as parcelas subsequentes (pendentes),
          // cada uma no seu mês de competência.
          await createSubsequentInstallments({
            group: {
              id: created.id,
              group_id: created.group_id || created.id,
              total: parseInt(formData.installments, 10),
            },
            first: {
              value: data.value,
              date: data.date,
              description: formData.description,
              category: formData.category,
              payment_method: formData.payment_method as PaymentMethod,
              patient_id: isPlanCategory ? formData.patient_id : '',
              notes: formData.notes || '',
            },
          })
        }
        toast({ title: 'Criado com sucesso' })
      }
      onOpenChange(false)
    } catch (err: any) {
      toast({ title: 'Erro ao salvar', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? 'Editar Ganho' : 'Novo Ganho'}</DialogTitle>
          <DialogDescription>
            Preencha os dados do ganho, incluindo a forma de pagamento.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="revenue-description">Descrição</Label>
            <Input
              id="revenue-description"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="revenue-value">Valor (R$)</Label>
              <Input
                id="revenue-value"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={formData.value}
                onChange={(e) => setFormData({ ...formData, value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="revenue-date">Data</Label>
              <Input
                id="revenue-date"
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="revenue-category">Categoria</Label>
            <Select
              value={formData.category}
              onValueChange={(v) => setFormData({ ...formData, category: v })}
            >
              <SelectTrigger id="revenue-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Paciente (apenas categoria Planos) — vincula a receita às parcelas do plano */}
          {isPlanCategory && (
            <div className="space-y-2">
              <Label htmlFor="revenue-patient">Paciente (plano)</Label>
              <Select
                value={formData.patient_id}
                onValueChange={(v) => setFormData({ ...formData, patient_id: v })}
              >
                <SelectTrigger id="revenue-patient">
                  <SelectValue placeholder="Selecione o paciente..." />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">
                Vincule o ganho ao paciente para acompanhar as parcelas do plano.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="revenue-payment-method">Forma de pagamento</Label>
            <Select
              value={formData.payment_method}
              onValueChange={(v) =>
                setFormData({
                  ...formData,
                  payment_method: v as PaymentMethod,
                  installments: v === 'avista_pix' ? '1' : formData.installments,
                })
              }
            >
              <SelectTrigger id="revenue-payment-method">
                <SelectValue placeholder="Selecione..." />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHOD_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isParcelado && (
            <div className="space-y-2">
              <Label htmlFor="revenue-installments">Em quantas vezes</Label>
              <Input
                id="revenue-installments"
                type="number"
                inputMode="numeric"
                min="1"
                max="48"
                step="1"
                required
                value={formData.installments}
                onChange={(e) => {
                  setFormData({ ...formData, installments: e.target.value })
                  setInstallmentsError('')
                }}
                aria-invalid={!!installmentsError}
              />
              {installmentsError && <p className="text-sm text-destructive">{installmentsError}</p>}
              {parseInt(formData.installments, 10) > 1 && (
                <p className="text-xs text-muted-foreground">
                  As parcelas seguintes serão criadas automaticamente nos meses seguintes, como
                  ganhos pendentes. Valor por parcela: o valor informado.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="revenue-notes">Observações</Label>
            <Textarea
              id="revenue-notes"
              rows={3}
              placeholder="Anotações livres sobre este lançamento..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <Switch
              id="received"
              checked={formData.received_status}
              onCheckedChange={(c) => setFormData({ ...formData, received_status: c })}
            />
            <Label htmlFor="received">Ganho Recebido?</Label>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button
              type="button"
              className="px-4 py-2 rounded-md border border-input bg-background text-sm hover:bg-accent"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? 'Salvando...' : 'Salvar'}
            </button>
            <input type="hidden" />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
