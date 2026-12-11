import { useState, useEffect, useMemo } from 'react'
import { Plus, Edit2, Trash2, CheckCircle2, Circle, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import { format } from 'date-fns'
import { RevenueDialog, paymentMethodLabel } from '@/components/financas/RevenueDialog'
import { useToast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import {
  CategoryPieChart,
  REVENUE_SLICE_COLORS,
  REVENUE_FIXED_COLORS,
} from '@/components/financas/CategoryPieChart'
import { isInstallmentRow } from '@/lib/installments'

export function RevenueList({ isAdmin, period }: { isAdmin?: boolean; period?: string }) {
  const [data, setData] = useState<any[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<any>(null)
  const { toast } = useToast()

  const loadData = async () => {
    try {
      const res = await pb.collection('revenue').getFullList({ sort: '-date,-created' })
      setData(res)
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    loadData()
  }, [])
  useRealtime('revenue', loadData)

  // Filtra as entradas pela competência aplicada (yyyy-MM).
  const filteredData = useMemo(() => {
    return data.filter((item) => !period || (item.date && item.date.startsWith(period)))
  }, [data, period])

  const totalRevenue = useMemo(() => {
    return filteredData.reduce((sum, item) => sum + (item.value || 0), 0)
  }, [filteredData])

  // Gráfico: distribuição de TODAS as entradas do mês por categoria.
  const revenueSlices = useMemo(() => {
    const byCategory = new Map<string, number>()
    for (const item of filteredData) {
      const name = item.category || 'Outros'
      byCategory.set(name, (byCategory.get(name) || 0) + (item.value || 0))
    }
    return Array.from(byCategory.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [filteredData])

  const handleDelete = async (id: string) => {
    if (!confirm('Deseja realmente excluir este registro?')) return
    try {
      await pb.collection('revenue').delete(id)
      toast({ title: 'Excluído com sucesso' })
    } catch (e) {
      toast({ title: 'Erro ao excluir', variant: 'destructive' })
    }
  }

  const handleToggleStatus = async (item: any) => {
    try {
      await pb.collection('revenue').update(item.id, { received_status: !item.received_status })
    } catch (e) {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-4">
      <Card className="bg-gradient-to-br from-card to-card/50 border-emerald-500/20">
        <CardContent className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/10">
              <TrendingUp className="size-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total de Entradas do mês</p>
              <p className="text-2xl font-bold text-emerald-600">
                {totalRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <CategoryPieChart
          title="Distribuição das Entradas"
          description="Todas as entradas do mês discriminadas por categoria."
          period={period}
          slices={revenueSlices}
          palette={REVENUE_SLICE_COLORS}
          colorMode="sequential"
          fixedColors={REVENUE_FIXED_COLORS}
          emptyIcon={<TrendingUp className="size-8 mb-2 opacity-40" />}
        />

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base font-semibold">Lançamentos de Entradas</CardTitle>
              <CardDescription>
                Recebimentos do mês, com forma de pagamento e status de recebimento.
              </CardDescription>
            </div>
            {isAdmin && (
              <Button
                onClick={() => {
                  setEditingItem(null)
                  setDialogOpen(true)
                }}
              >
                <Plus className="size-4 mr-2" /> Nova Entrada
              </Button>
            )}
          </CardHeader>
          <CardContent>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Forma de pagamento</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredData.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        {item.date ? format(new Date(item.date), 'dd/MM/yyyy') : '-'}
                      </TableCell>
                      <TableCell className="font-medium">
                        {item.description}
                        {isInstallmentRow(item) && (
                          <div className="text-[11px] text-muted-foreground mt-0.5">
                            Parcela {item.installment_no || 1} de {item.installments}
                          </div>
                        )}
                        {item.notes && (
                          <div className="text-[11px] text-muted-foreground italic mt-0.5">
                            Obs.: {item.notes}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{item.category}</Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {paymentMethodLabel(item.payment_method) || '—'}
                        {item.payment_method?.startsWith('parcelado') && item.installments
                          ? ` (${item.installments}x)`
                          : ''}
                      </TableCell>
                      <TableCell className="font-semibold">
                        {(item.value || 0).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </TableCell>
                      <TableCell>
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className="flex items-center gap-1 hover:opacity-80"
                          aria-label={
                            item.received_status ? 'Marcar como pendente' : 'Marcar como recebido'
                          }
                        >
                          {item.received_status ? (
                            <Badge className="bg-emerald-500 hover:bg-emerald-600">
                              <CheckCircle2 className="size-3 mr-1" /> Recebido
                            </Badge>
                          ) : (
                            <Badge variant="secondary">
                              <Circle className="size-3 mr-1" /> Pendente
                            </Badge>
                          )}
                        </button>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setEditingItem(item)
                            setDialogOpen(true)
                          }}
                          aria-label="Editar entrada"
                        >
                          <Edit2 className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(item.id)}
                          className="text-destructive"
                          aria-label="Excluir entrada"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredData.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-muted-foreground">
                        Nenhum registro encontrado para o período selecionado.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <RevenueDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editingItem} />
    </div>
  )
}
