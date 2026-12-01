import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Scale, HelpCircle, Save } from 'lucide-react'
import { formatBRL } from './SummaryCards'
import {
  IRPJ_RATE,
  IRPJ_ADDITIONAL_RATE,
  IRPJ_ADDITIONAL_THRESHOLD,
  CSLL_RATE,
  CSLL_PRESUMPTION_RATE,
} from '@/lib/tax-regimes'

const fmtPct = (v: number) => `${(v * 100).toFixed(0)}%`

interface Props {
  data: {
    lucroReal: {
      grossRevenue: number
      totalCosts: number
      taxesPaid: number
      realProfit: number
    }
    lucroPresumido: {
      taxableBase: number
      irpj: number
      csll: number
      totalPresumedTaxes: number
      presumedProfit: number
    }
  } | null
  presumptionRate: number
  onSaveRate: (rate: number) => Promise<void>
  savingRate: boolean
}

export function LucroComparativoSection({ data, presumptionRate, onSaveRate, savingRate }: Props) {
  const [rateInput, setRateInput] = useState(String(presumptionRate))
  const [rateDirty, setRateDirty] = useState(false)

  // Sincroniza o campo quando o valor persistido carrega/muda
  const effectiveInput = rateDirty ? rateInput : String(presumptionRate)

  if (!data) return null

  const { lucroReal, lucroPresumido } = data
  const diferenca = lucroReal.realProfit - lucroPresumido.presumedProfit

  const handleSave = async () => {
    const parsed = parseFloat(effectiveInput.replace(',', '.'))
    if (isNaN(parsed) || parsed <= 0 || parsed > 100) return
    await onSaveRate(parsed)
    setRateDirty(false)
  }

  return (
    <Card className="print:border-border">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between space-y-0">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          <CardTitle className="text-base font-semibold">Lucro Real x Lucro Presumido</CardTitle>
          <Badge variant="outline" className="text-xs font-normal">
            Simulação tributária
          </Badge>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <label
            htmlFor="presumption-rate"
            className="text-xs text-muted-foreground whitespace-nowrap"
          >
            % de presunção (IRPJ):
          </label>
          <Input
            id="presumption-rate"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={effectiveInput}
            onChange={(e) => {
              setRateInput(e.target.value)
              setRateDirty(true)
            }}
            className="w-20 h-8 text-sm"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={handleSave}
            disabled={savingRate || !rateDirty}
          >
            <Save className="h-3.5 w-3.5" />
            {savingRate ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          {/* Lucro Real */}
          <div className="rounded-lg border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm">Lucro Real</span>
              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-xs">
                Regime efetivo
              </Badge>
            </div>
            <div
              className={`text-3xl font-bold ${lucroReal.realProfit >= 0 ? 'text-success' : 'text-destructive'}`}
            >
              {formatBRL(lucroReal.realProfit)}
            </div>
            <dl className="text-xs text-muted-foreground space-y-1.5">
              <div className="flex justify-between">
                <dt>Receita bruta</dt>
                <dd className="font-medium text-foreground">{formatBRL(lucroReal.grossRevenue)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>(−) Custos operacionais + profissionais</dt>
                <dd className="font-medium text-destructive">−{formatBRL(lucroReal.totalCosts)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>(−) Impostos lançados no mês (categoria "Impostos")</dt>
                <dd className="font-medium text-destructive">−{formatBRL(lucroReal.taxesPaid)}</dd>
              </div>
            </dl>
          </div>

          {/* Lucro Presumido */}
          <div className="rounded-lg border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm">Lucro Presumido (simulação)</span>
              <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-xs">Estimado</Badge>
            </div>
            <div
              className={`text-3xl font-bold ${lucroPresumido.presumedProfit >= 0 ? 'text-amber-500' : 'text-destructive'}`}
            >
              {formatBRL(lucroPresumido.presumedProfit)}
            </div>
            <dl className="text-xs text-muted-foreground space-y-1.5">
              <div className="flex justify-between">
                <dt className="flex items-center gap-1">
                  Base de cálculo (presunção {presumptionRate}%)
                  <TooltipProvider delayDuration={0}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label="Como a base de presunção é calculada"
                          className="inline-flex text-muted-foreground hover:text-foreground"
                        >
                          <HelpCircle className="h-3 w-3" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64 text-xs">
                        Base de presunção = Receita Bruta × {presumptionRate}% (percentual típico de
                        serviços médicos, configurável acima). IRPJ: {fmtPct(IRPJ_RATE)} sobre a
                        base + {fmtPct(IRPJ_ADDITIONAL_RATE)} sobre o que exceder{' '}
                        {formatBRL(IRPJ_ADDITIONAL_THRESHOLD)}/mês de base. CSLL:{' '}
                        {fmtPct(CSLL_RATE)} sobre base presumida com presunção de{' '}
                        {fmtPct(CSLL_PRESUMPTION_RATE)} para CSLL.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </dt>
                <dd className="font-medium text-foreground">
                  {formatBRL(lucroPresumido.taxableBase)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>(−) IRPJ estimado</dt>
                <dd className="font-medium text-destructive">−{formatBRL(lucroPresumido.irpj)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>(−) CSLL estimada</dt>
                <dd className="font-medium text-destructive">−{formatBRL(lucroPresumido.csll)}</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-1.5">
                <dt className="font-medium text-foreground">Total de impostos presumidos</dt>
                <dd className="font-medium text-destructive">
                  −{formatBRL(lucroPresumido.totalPresumedTaxes)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-muted/50 p-3">
          <span className="text-sm text-muted-foreground">
            Diferença (Lucro Real − Lucro Presumido):
          </span>
          <span
            className={`text-base font-bold ${diferenca >= 0 ? 'text-success' : 'text-destructive'}`}
          >
            {formatBRL(diferenca)}
          </span>
        </div>

        <p className="text-xs text-muted-foreground">
          Esta é uma simulação para fins de visualização gerencial. Não substitui a contabilidade
          oficial nem a apuração feita pelo seu contador.
        </p>
      </CardContent>
    </Card>
  )
}

export function LucroComparativoSkeleton() {
  return <Skeleton className="h-[320px] w-full animate-shimmer" />
}
