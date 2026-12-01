import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Scale } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DashboardData } from '@/hooks/use-dashboard-data'

interface Props {
  isLoading: boolean
  data?: DashboardData
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

export function DashboardLucroComparativo({ isLoading, data }: Props) {
  if (isLoading) {
    return <Skeleton className="h-[160px] w-full animate-shimmer rounded-lg" />
  }
  if (!data) return null

  const { lucroReal, lucroPresumido } = data
  const diferenca = lucroReal.realProfit - lucroPresumido.presumedProfit

  const items = [
    {
      label: 'Lucro Real',
      hint: 'Com impostos efetivamente lançados',
      value: lucroReal.realProfit,
      color: 'text-success',
      bg: 'bg-success/10',
    },
    {
      label: 'Lucro Presumido',
      hint: `Simulação (${lucroPresumido.presumptionRate}% de presunção)`,
      value: lucroPresumido.presumedProfit,
      color: 'text-amber-500',
      bg: 'bg-amber-500/10',
    },
  ]

  return (
    <Card className="bg-card border-border rounded-lg">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pt-4 px-4">
        <CardTitle className="text-xs font-regular text-muted-foreground uppercase tracking-wider">
          Lucro Real x Lucro Presumido — mês atual
        </CardTitle>
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
          <Scale className="size-5 text-primary" />
        </div>
      </CardHeader>
      <CardContent className="pb-4 px-4">
        <div className="grid grid-cols-2 gap-4">
          {items.map((item) => (
            <div key={item.label} className="rounded-lg border border-border p-3">
              <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
              <div
                className={cn(
                  'text-2xl font-bold tracking-tight',
                  item.value >= 0 ? item.color : 'text-destructive',
                )}
              >
                {formatCurrency(item.value)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{item.hint}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
          <span className="text-xs text-muted-foreground">Diferença (Real − Presumido)</span>
          <span
            className={cn(
              'text-sm font-bold',
              diferenca >= 0 ? 'text-success' : 'text-destructive',
            )}
          >
            {formatCurrency(diferenca)}
          </span>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Simulação para visualização gerencial — não substitui a contabilidade oficial.
        </p>
      </CardContent>
    </Card>
  )
}
