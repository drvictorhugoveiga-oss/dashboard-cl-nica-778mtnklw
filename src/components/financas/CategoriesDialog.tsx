import { useMemo, useState } from 'react'
import { Plus, Trash2, Tags, TrendingUp, TrendingDown, Receipt, Loader2 } from 'lucide-react'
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
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { useFinanceCategories } from '@/hooks/useFinanceCategories'
import { createFinanceCategory, deleteFinanceCategory } from '@/services/finance_categories'
import type { FinanceCategoryKind } from '@/services/finance_categories'

const KIND_TABS: Array<{ value: FinanceCategoryKind; label: string; icon: React.ReactNode }> = [
  { value: 'revenue', label: 'Ganhos', icon: <TrendingUp className="size-3.5 mr-1.5" /> },
  {
    value: 'operational',
    label: 'Custos Operacionais',
    icon: <Receipt className="size-3.5 mr-1.5" />,
  },
  {
    value: 'professional',
    label: 'Custos Profissionais',
    icon: <TrendingDown className="size-3.5 mr-1.5" />,
  },
]

const KIND_LABELS: Record<FinanceCategoryKind, string> = {
  revenue: 'Ganhos',
  operational: 'Custos Operacionais',
  professional: 'Custos Profissionais',
}

export function CategoriesDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { byKind, refresh } = useFinanceCategories()
  const [kind, setKind] = useState<FinanceCategoryKind>('revenue')
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const list = useMemo(() => byKind[kind], [byKind, kind])

  const handleAdd = async () => {
    const name = newName.trim()
    if (!name) {
      toast({ title: 'Informe o nome da categoria', variant: 'destructive' })
      return
    }
    if (list.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: 'Essa categoria já existe', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await createFinanceCategory(name, kind)
      setNewName('')
      refresh()
      toast({ title: 'Categoria adicionada' })
    } catch (e: any) {
      toast({
        title: 'Erro ao adicionar categoria',
        description: e?.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (category: { id: string; name: string }) => {
    try {
      await deleteFinanceCategory(category.id)
      refresh()
      toast({ title: 'Categoria excluída' })
    } catch (e: any) {
      toast({
        title: 'Erro ao excluir categoria',
        description: e?.message,
        variant: 'destructive',
      })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tags className="size-5 text-primary" />
            Categorias de Finanças
          </DialogTitle>
          <DialogDescription>
            Adicione ou exclua as categorias disponíveis nos formulários de lançamento. Lançamentos
            antigos mantêm a categoria gravada, mesmo que a opção seja removida da lista depois.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={kind} onValueChange={(v) => setKind(v as FinanceCategoryKind)}>
          <TabsList className="w-full flex-wrap h-auto">
            {KIND_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="text-xs">
                {t.icon}
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="space-y-2">
          <Label htmlFor="nova-categoria">Nova categoria ({KIND_LABELS[kind]})</Label>
          <div className="flex gap-2">
            <Input
              id="nova-categoria"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome da categoria"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAdd()
                }
              }}
            />
            <Button type="button" onClick={handleAdd} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Adicionar
            </Button>
          </div>
        </div>

        <ScrollArea className="h-52 rounded-md border p-2">
          <div className="flex flex-wrap gap-2 p-1">
            {list.map((c) => (
              <Badge
                key={c.id}
                variant="outline"
                className="gap-1.5 py-1 pl-2.5 pr-1 text-sm font-normal"
              >
                {c.name}
                <button
                  type="button"
                  aria-label={`Excluir categoria ${c.name}`}
                  className="rounded-full p-0.5 text-muted-foreground hover:text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-destructive"
                  onClick={() => handleDelete(c)}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </Badge>
            ))}
            {list.length === 0 && (
              <p className="text-sm text-muted-foreground p-2">
                Nenhuma categoria para este tipo ainda.
              </p>
            )}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
