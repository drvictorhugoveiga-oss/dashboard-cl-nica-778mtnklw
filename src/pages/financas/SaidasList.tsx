import { useState, useEffect, useMemo } from 'react'
import {
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Circle,
  TrendingDown,
  AlertTriangle,
  Receipt,
  Check,
  Percent,
  Filter,
  Building2,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import pb from '@/lib/pocketbase/client'
import { useRealtime } from '@/hooks/use-realtime'
import { getSystemConfig, updateSystemConfig, SystemConfig } from '@/services/system_config'
import { CategoryPieChart } from '@/components/financas/CategoryPieChart'
import { OperationalCostsDialog } from '@/components/financas/OperationalCostsDialog'
import { ProfessionalCostsDialog } from '@/components/financas/ProfessionalCostsDialog'
import { useToast } from '@/hooks/use-toast'

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

const TYPE_LABEL = {
  operational: { label: 'Operacional', icon: Building2 },
  professional: { label: 'Funcionário', icon: Users },
} as const

interface UnifiedCost {
  id: string
  kind: 'operational' | 'professional'
  date?: string
  // Operational
  name?: string
  cost_value?: number
  // Professional
  professionalName?: string
  pixKey?: string
  cost_per_month?: number
  description?: string
  category: string
  paid_status: boolean
  raw: any
}

type TypeFilter = 'all' | 'operational' | 'professional'

export function SaidasList({ isAdmin, period }: { isAdmin?: boolean; period?: string }) {
  const [opData, setOpData] = useState<any[]>([])
  const [profData, setProfData] = useState<any[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogType, setDialogType] = useState<'operational' | 'professional'>('operational')
  const [editingItem, setEditingItem] = useState<any>(null)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  // Tax estimate / budget limit state
  const [taxConfigRecord, setTaxConfigRecord] = useState<SystemConfig | null>(null)
  const [taxEstimate, setTaxEstimate] = useState<number>(5000)
  const [isEditingEstimate, setIsEditingEstimate] = useState(false)
  const [tempEstimate, setTempEstimate] = useState<string>('5000')
  const [savingEstimate, setSavingEstimate] = useState(false)

  const { toast } = useToast()

  const loadOperational = async () => {
    try {
      const res = await pb.collection('operational_costs').getFullList({ sort: '-date,-created' })
      setOpData(res)
    } catch (e) {
      console.error(e)
    }
  }

  const loadProfessional = async () => {
    try {
      const res = await pb
        .collection('professional_costs')
        .getFullList({ expand: 'professional_id', sort: '-date,-created' })
      setProfData(res)
    } catch (e) {
      console.error(e)
    }
  }

  const loadTaxConfig = async () => {
    try {
      const config = await getSystemConfig('tax_monthly_estimate')
      setTaxConfigRecord(config)
      setTaxEstimate(config.value_number ?? 0)
      setTempEstimate((config.value_number ?? 0).toString())
    } catch (e) {
      setTaxEstimate(5000)
      setTempEstimate('5000')
    }
  }

  useEffect(() => {
    loadOperational()
    loadProfessional()
    loadTaxConfig()
  }, [])

  useRealtime('operational_costs', loadOperational)
  useRealtime('professional_costs', loadProfessional)
  useRealtime('professionals', loadProfessional)
  useRealtime('system_config', loadTaxConfig)

  // Une os dois tipos de custo numa única lista, já mapeada para a tabela.
  const allCosts = useMemo<UnifiedCost[]>(
    () => [
      ...opData.map((item): UnifiedCost => {
        const d = item.date ? item.date.substring(0, 10) : ''
        return {
          id: item.id,
          kind: 'operational',
          date: d,
          name: item.name,
          cost_value: item.cost_value || 0,
          description: item.description || '',
          category: item.category || 'Outros',
          paid_status: !!item.paid_status,
          raw: item,
        }
      }),
      ...profData.map((item): UnifiedCost => {
        const d = item.date ? item.date.substring(0, 10) : ''
        return {
          id: item.id,
          kind: 'professional',
          date: d,
          professionalName: item.expand?.professional_id?.name || 'Desconhecido',
          pixKey: item.expand?.professional_id?.pix_key || '',
          cost_per_month: item.cost_per_month || 0,
          description: item.description || '',
          category: item.category || 'Outros',
          paid_status: !!item.paid_status,
          raw: item,
        }
      }),
    ],
    [opData, profData],
  )

  const monthCosts = useMemo(
    () => allCosts.filter((item) => !period || (item.date && item.date.startsWith(period))),
    [allCosts, period],
  )

  const valueOf = (item: UnifiedCost) => item.cost_value || item.cost_per_month || 0

  const totalCosts = useMemo(() => monthCosts.reduce((sum, i) => sum + valueOf(i), 0), [monthCosts])
  const totalOperational = useMemo(
    () => monthCosts.filter((i) => i.kind === 'operational').reduce((s, i) => s + valueOf(i), 0),
    [monthCosts],
  )
  const totalProfessional = useMemo(
    () => monthCosts.filter((i) => i.kind === 'professional').reduce((s, i) => s + valueOf(i), 0),
    [monthCosts],
  )

  const taxCosts = useMemo(
    () =>
      monthCosts
        .filter((i) => i.category === 'Impostos')
        .reduce((sum, item) => sum + valueOf(item), 0),
    [monthCosts],
  )

  const taxPercentage = totalCosts > 0 ? (taxCosts / totalCosts) * 100 : 0
  const isTaxExceeded = taxEstimate > 0 && taxCosts > taxEstimate
  const taxExcessAmount = taxCosts - taxEstimate

  // Gráfico: distribuição de TODOS os gastos por categoria (operacionais + profissionais).
  const chartSlices = useMemo(() => {
    const byCategory = new Map<string, number>()
    for (const item of monthCosts) {
      byCategory.set(item.category, (byCategory.get(item.category) || 0) + valueOf(item))
    }
    return Array.from(byCategory.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthCosts])

  // Categorias presentes no mês (para o filtro).
  const categoryOptions = useMemo(() => {
    return Array.from(new Set(monthCosts.map((i) => i.category))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
    )
  }, [monthCosts])

  const displayedData = useMemo(() => {
    return monthCosts
      .filter((i) => (typeFilter === 'all' ? true : i.kind === typeFilter))
      .filter((i) => (categoryFilter === 'all' ? true : i.category === categoryFilter))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  }, [monthCosts, typeFilter, categoryFilter])

  const handleDelete = async (item: UnifiedCost) => {
    if (!confirm('Deseja realmente excluir este registro?')) return
    const collection = item.kind === 'operational' ? 'operational_costs' : 'professional_costs'
    try {
      await pb.collection(collection).delete(item.id)
      toast({ title: 'Excluído com sucesso' })
    } catch (e) {
      toast({ title: 'Erro ao excluir', variant: 'destructive' })
    }
  }

  const handleToggleStatus = async (item: UnifiedCost) => {
    const collection = item.kind === 'operational' ? 'operational_costs' : 'professional_costs'
    try {
      await pb.collection(collection).update(item.id, { paid_status: !item.paid_status })
    } catch (e) {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' })
    }
  }

  const handleSaveTaxEstimate = async () => {
    const val = parseFloat(tempEstimate)
    if (isNaN(val) || val < 0) {
      toast({
        title: 'Valor inválido',
        description: 'A estimativa deve ser um número maior ou igual a zero.',
        variant: 'destructive',
      })
      return
    }

    setSavingEstimate(true)
    try {
      if (taxConfigRecord) {
        const updated = await updateSystemConfig(taxConfigRecord.id, { value_number: val })
        setTaxConfigRecord(updated)
        setTaxEstimate(updated.value_number)
      } else {
        const created = await pb.collection('system_config').create({
          key: 'tax_monthly_estimate',
          value_number: val,
          value_text: 'Estimativa planejada de impostos mensais',
        })
        setTaxConfigRecord(created as any)
        setTaxEstimate(val)
      }
      setIsEditingEstimate(false)
      toast({ title: 'Estimativa de impostos atualizada com sucesso!' })
    } catch (e: any) {
      toast({
        title: 'Erro ao salvar estimativa',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setSavingEstimate(false)
    }
  }

  const openNewDialog = (type: 'operational' | 'professional') => {
    setEditingItem(null)
    setDialogType(type)
    setDialogOpen(true)
  }

  const openEditDialog = (item: UnifiedCost) => {
    setEditingItem(item.raw)
    setDialogType(item.kind)
    setDialogOpen(true)
  }

  const typeFilters: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: `Todos (${monthCosts.length})` },
    {
      value: 'operational',
      label: `Operacionais (${monthCosts.filter((i) => i.kind === 'operational').length})`,
    },
    {
      value: 'professional',
      label: `Funcionários (${monthCosts.filter((i) => i.kind === 'professional').length})`,
    },
  ]

  return (
    <div className="space-y-6">
      {/* Alerta de Custo se ultrapassar a meta */}
      {isTaxExceeded && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-lg bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-200 shadow-sm"
        >
          <div className="p-2 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
            <AlertTriangle className="size-5" />
          </div>
          <div className="flex-1">
            <h4 className="font-semibold text-sm flex items-center gap-2">
              Alerta de Custo: Estimativa de Impostos Excedida
            </h4>
            <p className="text-sm mt-1 text-amber-900/80 dark:text-amber-200/90">
              O total de <strong>Impostos</strong> no mês selecionado ({formatCurrency(taxCosts)})
              ultrapassou a meta planejada de {formatCurrency(taxEstimate)} por{' '}
              <strong className="text-destructive font-bold">
                {formatCurrency(taxExcessAmount)}
              </strong>
              .
            </p>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Total de Saídas (combinado) */}
        <Card className="bg-gradient-to-br from-card to-card/50 border-destructive/20 shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <TrendingDown className="size-5 text-destructive" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Total de Saídas do mês
                </p>
                <p className="text-2xl font-bold text-destructive">{formatCurrency(totalCosts)}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Operacionais {formatCurrency(totalOperational)} · Funcionários{' '}
                  {formatCurrency(totalProfessional)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Total de Impostos e % */}
        <Card className="bg-gradient-to-br from-card to-card/50 border-amber-500/20 shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-amber-500/10">
                  <Receipt className="size-5 text-amber-500" />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Total em Impostos
                  </p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                      {formatCurrency(taxCosts)}
                    </p>
                    {isTaxExceeded && (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                        <AlertTriangle className="size-3 mr-1" /> Acima da meta
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <Badge variant="outline" className="font-semibold text-xs border-amber-500/40">
                  <Percent className="size-3 mr-1 text-amber-500" />
                  {taxPercentage.toFixed(1)}% do total
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Estimativa Planejada de Impostos (Editável) */}
        <Card className="bg-gradient-to-br from-card to-card/50 border-border shadow-sm md:col-span-2">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Estimativa Mensal de Impostos
                </p>
                {isEditingEstimate ? (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        R$
                      </span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        className="h-8 w-32 pl-8 text-sm"
                        value={tempEstimate}
                        onChange={(e) => setTempEstimate(e.target.value)}
                        aria-label="Nova estimativa mensal de impostos"
                      />
                    </div>
                    <Button
                      size="sm"
                      className="h-8 px-2"
                      onClick={handleSaveTaxEstimate}
                      disabled={savingEstimate}
                      aria-label="Salvar estimativa"
                    >
                      <Check className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2"
                      onClick={() => {
                        setTempEstimate(taxEstimate.toString())
                        setIsEditingEstimate(false)
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <p className="text-2xl font-bold">{formatCurrency(taxEstimate)}</p>
                    {isAdmin !== false && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setTempEstimate(taxEstimate.toString())
                          setIsEditingEstimate(true)
                        }}
                        aria-label="Editar estimativa de impostos"
                      >
                        <Edit2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              Meta de teto para emissão do alerta visual no mês.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Gráfico + Tabela */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CategoryPieChart
          title="Distribuição das Saídas"
          description="Todos os gastos do mês por categoria (operacionais + de funcionários)."
          period={period}
          slices={chartSlices}
          highlight="Impostos"
          emptyIcon={<TrendingDown className="size-8 mb-2 opacity-40" />}
        />

        {/* Tabela unificada de Lançamentos */}
        <Card className="lg:col-span-2 shadow-sm">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
            <div>
              <CardTitle className="text-base font-semibold">Lançamentos de Saídas</CardTitle>
              <CardDescription>
                Custos operacionais e de funcionários juntos — a coluna Tipo indica a origem.
              </CardDescription>
            </div>
            {isAdmin !== false && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="h-8">
                    <Plus className="size-4 mr-1.5" /> Novo Lançamento
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => openNewDialog('operational')}>
                    <Building2 className="size-4 mr-2" aria-hidden="true" />
                    Gasto operacional
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openNewDialog('professional')}>
                    <Users className="size-4 mr-2" aria-hidden="true" />
                    Custo com profissional
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Filtros rápidos */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-md border text-xs">
                <Filter className="size-3.5 text-muted-foreground ml-1.5" aria-hidden="true" />
                {typeFilters.map((f) => (
                  <Button
                    key={f.value}
                    size="sm"
                    variant={typeFilter === f.value ? 'default' : 'ghost'}
                    className="h-7 text-xs px-2.5"
                    onClick={() => setTypeFilter(f.value)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>

              {categoryOptions.length > 0 && (
                <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-md border text-xs">
                  <Button
                    size="sm"
                    variant={categoryFilter === 'all' ? 'default' : 'ghost'}
                    className="h-7 text-xs px-2.5"
                    onClick={() => setCategoryFilter('all')}
                  >
                    Todas as categorias
                  </Button>
                  {categoryOptions.map((c) => (
                    <Button
                      key={c}
                      size="sm"
                      variant={categoryFilter === c ? 'default' : 'ghost'}
                      className="h-7 text-xs px-2.5"
                      onClick={() => setCategoryFilter(c)}
                    >
                      {c}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Nome / Profissional</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedData.map((item) => {
                    const TypeIcon = TYPE_LABEL[item.kind].icon
                    return (
                      <TableRow
                        key={`${item.kind}-${item.id}`}
                        className={item.category === 'Impostos' ? 'bg-amber-500/5' : ''}
                      >
                        <TableCell>
                          {item.date ? item.date.split('-').reverse().join('/') : '-'}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              item.kind === 'professional'
                                ? 'border-violet-500/50 text-violet-600 dark:text-violet-400'
                                : 'border-blue-500/50 text-blue-600 dark:text-blue-400'
                            }
                          >
                            <TypeIcon className="size-3 mr-1" aria-hidden="true" />
                            {TYPE_LABEL[item.kind].label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{item.professionalName || item.name}</div>
                          {item.kind === 'professional' && (
                            <div className="text-[11px] text-muted-foreground">
                              {item.pixKey ? `PIX: ${item.pixKey}` : 'Sem chave PIX'}
                            </div>
                          )}
                          {item.kind === 'operational' && item.description && (
                            <div className="text-[11px] text-muted-foreground">
                              {item.description}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.category === 'Impostos' ? 'default' : 'outline'}
                            className={
                              item.category === 'Impostos'
                                ? 'bg-amber-500 text-white hover:bg-amber-600'
                                : ''
                            }
                          >
                            {item.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold">
                          {formatCurrency(valueOf(item))}
                        </TableCell>
                        <TableCell>
                          <button
                            onClick={() => handleToggleStatus(item)}
                            className="flex items-center gap-1 hover:opacity-80"
                            aria-label={
                              item.paid_status ? 'Marcar como pendente' : 'Marcar como pago'
                            }
                          >
                            {item.paid_status ? (
                              <Badge className="bg-emerald-500 hover:bg-emerald-600">
                                <CheckCircle2 className="size-3 mr-1" /> Pago
                              </Badge>
                            ) : (
                              <Badge variant="secondary">
                                <Circle className="size-3 mr-1" /> Pendente
                              </Badge>
                            )}
                          </button>
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          {isAdmin !== false && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={() => openEditDialog(item)}
                                aria-label="Editar lançamento"
                              >
                                <Edit2 className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive"
                                onClick={() => handleDelete(item)}
                                aria-label="Excluir lançamento"
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  {displayedData.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        {monthCosts.length === 0
                          ? 'Nenhum lançamento de saída registrado para o período selecionado.'
                          : 'Nenhum lançamento corresponde aos filtros selecionados.'}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Formulários: cada tipo mantém sua estrutura e campos */}
      {dialogType === 'operational' ? (
        <OperationalCostsDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editingItem} />
      ) : (
        <ProfessionalCostsDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          item={editingItem}
        />
      )}
    </div>
  )
}
