import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RevenueList } from './RevenueList'
import { OperationalCostsList } from '@/components/financas/OperationalCostsList'
import { ProfessionalCostsList } from './ProfessionalCostsList'
import { format, addMonths, subMonths, setMonth, setYear } from 'date-fns'
import { ChevronLeft, ChevronRight, Download, Tags } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ExportFinanceDialog } from '@/components/financas/ExportFinanceDialog'
import { CategoriesDialog } from '@/components/financas/CategoriesDialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

export default function FinancasPage() {
  const { usuario } = useAuth()
  const isAdmin = usuario?.role === 'admin'
  // Rascunho (o que o usuário está escolhendo) e competência aplicada (o que filtra os dados).
  // A lista e os totais só atualizam quando o botão "Aplicar" é acionado.
  const [draftDate, setDraftDate] = useState(() => new Date())
  const [appliedDate, setAppliedDate] = useState(() => new Date())
  const [exportOpen, setExportOpen] = useState(false)
  const [categoriesOpen, setCategoriesOpen] = useState(false)

  if (usuario && usuario.role !== 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  const period = format(appliedDate, 'yyyy-MM')
  const currentMonth = draftDate.getMonth()
  const currentYear = draftDate.getFullYear()

  const handleMonthChange = (val: string) => {
    setDraftDate(setMonth(draftDate, parseInt(val, 10)))
  }

  const handleYearChange = (val: string) => {
    setDraftDate(setYear(draftDate, parseInt(val, 10)))
  }

  const handleApply = () => {
    setAppliedDate(draftDate)
  }

  const years = Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - 5 + i)
  const periodLabel = format(appliedDate, 'MM/yyyy')

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finanças</h1>
          <p className="text-muted-foreground mt-1">
            Gestão centralizada de ganhos e custos da clínica.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-4 rounded-lg border border-border shadow-sm">
          <div className="w-full sm:w-[180px]">
            <Select value={currentMonth.toString()} onValueChange={handleMonthChange}>
              <SelectTrigger aria-label="Mês">
                <SelectValue placeholder="Mês" />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => (
                  <SelectItem key={i} value={i.toString()}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-full sm:w-[120px]">
            <Select value={currentYear.toString()} onValueChange={handleYearChange}>
              <SelectTrigger aria-label="Ano">
                <SelectValue placeholder="Ano" />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={y.toString()}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            onClick={handleApply}
            className="w-full sm:w-auto bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Aplicar
          </Button>

          <Button
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setExportOpen(true)}
            aria-label="Exportar dados financeiros"
          >
            <Download className="size-4 mr-2" aria-hidden="true" />
            Exportar
          </Button>

          {isAdmin && (
            <Button
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => setCategoriesOpen(true)}
              aria-label="Gerenciar categorias"
            >
              <Tags className="size-4 mr-2" aria-hidden="true" />
              Categorias
            </Button>
          )}
        </div>
      </div>

      <p className="text-sm text-muted-foreground -mt-3 sm:text-right">
        Competência exibida: <span className="font-medium text-foreground">{periodLabel}</span>
      </p>

      <Tabs defaultValue="ganhos" className="w-full">
        <TabsList className="w-full justify-start border-b rounded-none h-auto p-0 bg-transparent overflow-x-auto overflow-y-hidden hide-scrollbar">
          <TabsTrigger
            value="ganhos"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-4 py-2"
          >
            Ganhos
          </TabsTrigger>
          <TabsTrigger
            value="custos-operacionais"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-4 py-2"
          >
            Custos Operacionais
          </TabsTrigger>
          <TabsTrigger
            value="custos-profissionais"
            className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-4 py-2"
          >
            Custos de Profissionais
          </TabsTrigger>
        </TabsList>

        <div className="pt-6">
          <TabsContent value="ganhos" className="m-0 focus-visible:outline-none">
            <RevenueList isAdmin={isAdmin} period={period} />
          </TabsContent>
          <TabsContent value="custos-operacionais" className="m-0 focus-visible:outline-none">
            <OperationalCostsList isAdmin={isAdmin} period={period} />
          </TabsContent>
          <TabsContent
            value="custos-profissionais"
            className="m-0 focus-visible:outline-none space-y-4"
          >
            <ProfessionalCostsList isAdmin={isAdmin} period={period} />
          </TabsContent>
        </div>
      </Tabs>

      <ExportFinanceDialog open={exportOpen} onOpenChange={setExportOpen} />
      <CategoriesDialog open={categoriesOpen} onOpenChange={setCategoriesOpen} />
    </div>
  )
}
