import { useState, useEffect, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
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

export type SaidaKind = 'operational' | 'professional'

/**
 * Formulário unificado de Saída. Adapta os campos conforme o tipo:
 * - Operacional: Nome/Motivo livre + categorias operacionais.
 * - Profissional: mantém a estrutura atual — seletor com o nome do profissional,
 *   valor do mês e categorias de profissionais.
 * Ambos os tipos têm o campo "Observações" (salvo em notes).
 */
export function SaidaDialog({
  open,
  onOpenChange,
  item,
  defaultKind = 'operational',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: any | null
  defaultKind?: SaidaKind
}) {
  const [kind, setKind] = useState<SaidaKind>(() =>
    item?.kind === 'professional' || item?.professional_id ? 'professional' : defaultKind,
  )
  const [formData, setFormData] = useState({
    name: '',
    professional_id: '',
    value: '',
    date: '',
    category: '',
    paid_status: false,
    description: '',
    notes: '',
  })
  const [professionals, setProfessionals] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(false)
  const [professionalError, setProfessionalError] = useState('')
  const { toast } = useToast()
  const { byKind } = useFinanceCategories()

  const isProfessional = kind === 'professional'

  // Categorias do tipo escolhido, vindas da coleção finance_categories (botão "Categorias").
  // Lançamento em edição com categoria fora da lista mantém a opção, preservando o histórico.
  const categoryOptions = useMemo(() => {
    const list = (isProfessional ? byKind.professional : byKind.operational).map((c) => c.name)
    if (item?.category && !list.includes(item.category)) list.unshift(item.category)
    if (list.length === 0) list.push('Outros')
    return list
  }, [byKind, isProfessional, item])

  useEffect(() => {
    if (!open) return
    pb.collection('professionals')
      .getFullList({ sort: 'name' })
      .then((res: any[]) => setProfessionals(res.map((p) => ({ id: p.id, name: p.name }))))
      .catch(console.error)
  }, [open])

  useEffect(() => {
    if (!open) return
    if (item) {
      setKind(item.kind === 'professional' || item.professional_id ? 'professional' : 'operational')
      setFormData({
        name: item.name || '',
        professional_id: item.professional_id || '',
        value: (item.cost_value ?? item.cost_per_month ?? '').toString(),
        date: item.date ? item.date.split(' ')[0].split('T')[0] : '',
        category: item.category || 'Outros',
        paid_status: !!item.paid_status,
        description: item.description || '',
        notes: item.notes || '',
      })
    } else {
      setKind(defaultKind)
      setFormData({
        name: '',
        professional_id: '',
        value: '',
        date: new Date().toISOString().split('T')[0],
        category: '',
        paid_status: false,
        description: '',
        notes: '',
      })
    }
    setProfessionalError('')
  }, [item, open, defaultKind])

  // Ao trocar o tipo, ajusta a categoria para a primeira do tipo correspondente.
  const handleKindChange = (v: SaidaKind) => {
    setKind(v)
    const opts = (v === 'professional' ? byKind.professional : byKind.operational).map(
      (c) => c.name,
    )
    setFormData((f) => ({ ...f, category: opts[0] || 'Outros' }))
    setProfessionalError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isProfessional && !formData.professional_id) {
      setProfessionalError('Selecione o profissional')
      return
    }
    setLoading(true)
    try {
      const data: Record<string, any> = {
        date: `${formData.date} 12:00:00.000Z`,
        category: formData.category,
        paid_status: formData.paid_status,
        description: formData.description,
        notes: formData.notes,
      }
      if (item) data.id = item.id

      if (isProfessional) {
        data.professional_id = formData.professional_id
        data.cost_per_month = parseFloat(formData.value)
        data.plan_id = null
      } else {
        data.name = formData.name
        data.cost_value = parseFloat(formData.value)
      }

      if (item) {
        await pb
          .collection(isProfessional ? 'professional_costs' : 'operational_costs')
          .update(item.id, data)
        toast({ title: 'Atualizado com sucesso' })
      } else {
        await pb
          .collection(isProfessional ? 'professional_costs' : 'operational_costs')
          .create(data)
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
          <DialogTitle>
            {item
              ? 'Editar Saída'
              : isProfessional
                ? 'Novo Custo com Profissional'
                : 'Novo Gasto Operacional'}
          </DialogTitle>
          <DialogDescription>
            {isProfessional
              ? 'Custo vinculado a um profissional da clínica.'
              : 'Gasto operacional da clínica (aluguel, insumos, impostos etc.).'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Tipo — define os campos abaixo e a coleção onde o registro é salvo */}
          <div className="space-y-2">
            <Label htmlFor="saida-kind">Tipo de saída</Label>
            <Select value={kind} onValueChange={(v) => handleKindChange(v as SaidaKind)}>
              <SelectTrigger id="saida-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="operational">Gasto operacional</SelectItem>
                <SelectItem value="professional">Custo com profissional</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isProfessional ? (
            <div className="space-y-2">
              <Label htmlFor="saida-professional">Profissional</Label>
              <Select
                value={formData.professional_id}
                onValueChange={(v) => {
                  setFormData({ ...formData, professional_id: v })
                  setProfessionalError('')
                }}
              >
                <SelectTrigger id="saida-professional" aria-invalid={!!professionalError}>
                  <SelectValue placeholder="Selecione o profissional" />
                </SelectTrigger>
                <SelectContent>
                  {professionals.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {professionalError && <p className="text-sm text-destructive">{professionalError}</p>}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="saida-name">Nome/Motivo</Label>
              <Input
                id="saida-name"
                required
                autoComplete="off"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="saida-value">Valor (R$)</Label>
              <Input
                id="saida-value"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={formData.value}
                onChange={(e) => setFormData({ ...formData, value: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="saida-date">Data</Label>
              <Input
                id="saida-date"
                type="date"
                required
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="saida-category">Categoria</Label>
            <Select
              value={formData.category}
              onValueChange={(v) => setFormData({ ...formData, category: v })}
            >
              <SelectTrigger id="saida-category">
                <SelectValue placeholder="Selecione a categoria" />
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

          <div className="space-y-2">
            <Label htmlFor="saida-description">Descrição (Opcional)</Label>
            <Input
              id="saida-description"
              autoComplete="off"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="saida-notes">Observações</Label>
            <Textarea
              id="saida-notes"
              rows={3}
              placeholder="Anotações livres sobre este lançamento..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <Switch
              id="saida-paid"
              checked={formData.paid_status}
              onCheckedChange={(c) => setFormData({ ...formData, paid_status: c })}
            />
            <Label htmlFor="saida-paid">Custo Pago?</Label>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
