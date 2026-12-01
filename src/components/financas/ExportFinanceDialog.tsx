import { useState } from 'react'
import { Loader2, FileSpreadsheet, FileText } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { subDays, startOfDay, endOfDay, format } from 'date-fns'
import {
  fetchFinanceExportData,
  exportToXlsx,
  exportToPdf,
  type ExportPeriod,
} from '@/lib/finance-export'

type Preset = '15d' | '30d' | '90d' | 'custom'

const PRESET_OPTIONS: { value: Preset; label: string }[] = [
  { value: '15d', label: 'Últimos 15 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'custom', label: 'Período personalizado' },
]

export function ExportFinanceDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { toast } = useToast()
  const [preset, setPreset] = useState<Preset>('30d')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loading, setLoading] = useState<'xlsx' | 'pdf' | null>(null)

  const resolvePeriod = (): ExportPeriod | null => {
    if (preset === 'custom') {
      if (!startDate || !endDate) return null
      const s = startOfDay(new Date(startDate + 'T12:00:00'))
      const e = endOfDay(new Date(endDate + 'T12:00:00'))
      if (s > e) return null
      return { start: s, end: e }
    }
    const days = preset === '15d' ? 15 : preset === '30d' ? 30 : 90
    return { start: startOfDay(subDays(new Date(), days)), end: endOfDay(new Date()) }
  }

  const periodIsValid = preset !== 'custom' || (!!startDate && !!endDate && startDate <= endDate)

  const handleExport = async (fmt: 'xlsx' | 'pdf') => {
    const period = resolvePeriod()
    if (!period) {
      toast({
        title: 'Período inválido',
        description: 'Verifique as datas inicial e final do período personalizado.',
        variant: 'destructive',
      })
      return
    }
    setLoading(fmt)
    try {
      const data = await fetchFinanceExportData(period)
      if (fmt === 'xlsx') {
        exportToXlsx(data, period)
      } else {
        exportToPdf(data, period)
      }
      toast({
        title: 'Exportação concluída',
        description: `Arquivo ${
          fmt === 'xlsx' ? 'Excel (XLSX)' : 'PDF'
        } gerado com os lançamentos de ${format(period.start, 'dd/MM/yyyy')} a ${format(
          period.end,
          'dd/MM/yyyy',
        )}.`,
      })
    } catch (e: any) {
      console.error(e)
      toast({
        title: 'Erro ao exportar',
        description: e?.message || 'Não foi possível gerar o arquivo.',
        variant: 'destructive',
      })
    } finally {
      setLoading(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Exportar dados financeiros</DialogTitle>
          <DialogDescription>
            Escolha o período e exporte os lançamentos de Entradas e Saídas (custos operacionais e
            de profissionais) para PDF ou Excel.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="export-period">Período</Label>
            <Select value={preset} onValueChange={(v) => setPreset(v as Preset)}>
              <SelectTrigger id="export-period" aria-label="Período de exportação">
                <SelectValue placeholder="Selecione o período" />
              </SelectTrigger>
              <SelectContent>
                {PRESET_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="export-start">Data inicial</Label>
                <Input
                  id="export-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="export-end">Data final</Label>
                <Input
                  id="export-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          )}

          {preset !== 'custom' && (
            <p className="text-sm text-muted-foreground">
              {PRESET_OPTIONS.find((o) => o.value === preset)?.label} — de{' '}
              {format(
                startOfDay(subDays(new Date(), preset === '15d' ? 15 : preset === '30d' ? 30 : 90)),
                'dd/MM/yyyy',
              )}{' '}
              até hoje.
            </p>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={!periodIsValid || loading !== null}
            onClick={() => handleExport('xlsx')}
          >
            {loading === 'xlsx' ? (
              <Loader2 className="size-4 mr-2 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="size-4 mr-2" aria-hidden="true" />
            )}
            Exportar Excel (XLSX)
          </Button>
          <Button
            type="button"
            className="w-full"
            disabled={!periodIsValid || loading !== null}
            onClick={() => handleExport('pdf')}
          >
            {loading === 'pdf' ? (
              <Loader2 className="size-4 mr-2 animate-spin" aria-hidden="true" />
            ) : (
              <FileText className="size-4 mr-2" aria-hidden="true" />
            )}
            Exportar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
