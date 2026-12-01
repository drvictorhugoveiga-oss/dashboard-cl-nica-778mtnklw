import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Users } from 'lucide-react'
import type { ActivePlanRow } from '@/hooks/use-dashboard-data'

export function ActivePlansStatus({
  isLoading,
  data,
}: {
  isLoading: boolean
  data?: ActivePlanRow[]
}) {
  const rows = data || []
  const totalActive = rows.reduce((sum, r) => sum + r.count, 0)
  const fullyPaid = rows.filter((r) => r.status === 'quite').reduce((s, r) => s + r.count, 0)
  const withMissing = rows.filter((r) => r.status === 'faltam').reduce((s, r) => s + r.count, 0)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-base font-semibold">Planos Ativos</CardTitle>
        <Badge variant="secondary" className="gap-1">
          <Users className="size-3" />
          {totalActive} ativo{totalActive === 1 ? '' : 's'}
        </Badge>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Nenhum plano ativo no momento.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 mb-4">
              <div className="rounded-lg border bg-emerald-50 dark:bg-emerald-950/40 p-3">
                <p className="text-xs text-muted-foreground">Planos quite</p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {fullyPaid}
                </p>
              </div>
              <div className="rounded-lg border bg-amber-50 dark:bg-amber-950/40 p-3">
                <p className="text-xs text-muted-foreground">Com parcelas em aberto</p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {withMissing}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {rows.map((row) => (
                <div key={row.planId} className="rounded-md border">
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{row.plan}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.count} paciente{row.count === 1 ? '' : 's'}
                        {row.status === 'faltam' && row.missingInstallments > 0
                          ? ` · ${row.missingInstallments} parcela${
                              row.missingInstallments === 1 ? '' : 's'
                            } em aberto`
                          : ''}
                      </p>
                    </div>
                    {row.status === 'quite' ? (
                      <Badge className="bg-emerald-500 hover:bg-emerald-600 shrink-0">Quite</Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-amber-500 text-amber-600 dark:text-amber-400 shrink-0"
                      >
                        Faltam {row.missingInstallments ?? '—'} parcela
                        {row.missingInstallments === 1 ? '' : 's'}
                      </Badge>
                    )}
                  </div>
                  {row.patients.length > 0 && (
                    <div className="border-t px-3 py-2 space-y-1.5">
                      {row.patients.map((p) => (
                        <div
                          key={p.patientId}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="truncate">{p.patientName}</span>
                          {p.status === 'quite' ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-500 text-emerald-600 dark:text-emerald-400 shrink-0"
                            >
                              Quite
                            </Badge>
                          ) : p.status === 'sem-lancamentos' ? (
                            <span className="text-xs text-muted-foreground shrink-0">
                              Sem parcelas lançadas
                            </span>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-amber-500 text-amber-600 dark:text-amber-400 shrink-0"
                            >
                              Faltam {p.missingInstallments} parcela
                              {p.missingInstallments === 1 ? '' : 's'}
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
