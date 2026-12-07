import { useState } from 'react'
import { Loader2, Plus, Stethoscope, Trash2 } from 'lucide-react'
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
import { useToast } from '@/hooks/use-toast'
import { useProfessions } from '@/hooks/useProfessions'
import { createProfession, deleteProfession } from '@/services/professions'

export function ProfessionsDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { professions, refresh } = useProfessions()
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const handleAdd = async () => {
    const name = newName.trim()
    if (!name) {
      toast({ title: 'Informe o nome da profissão', variant: 'destructive' })
      return
    }
    if (professions.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      toast({ title: 'Essa profissão já existe', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await createProfession(name)
      setNewName('')
      refresh()
      toast({ title: 'Profissão adicionada' })
    } catch (e: any) {
      toast({
        title: 'Erro ao adicionar profissão',
        description: e?.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (profession: { id: string; name: string }) => {
    try {
      await deleteProfession(profession.id)
      refresh()
      toast({ title: 'Profissão excluída' })
    } catch (e: any) {
      toast({
        title: 'Erro ao excluir profissão',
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
            <Stethoscope className="size-5 text-primary" />
            Profissões
          </DialogTitle>
          <DialogDescription>
            Adicione ou exclua as profissões disponíveis no cadastro de profissionais. Registros
            antigos mantêm a profissão gravada, mesmo que a opção seja removida da lista depois.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="nova-profissao">Nova profissão</Label>
          <div className="flex gap-2">
            <Input
              id="nova-profissao"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome da profissão"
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
            {professions.map((p) => (
              <Badge
                key={p.id}
                variant="outline"
                className="gap-1.5 py-1 pl-2.5 pr-1 text-sm font-normal"
              >
                {p.name}
                <button
                  type="button"
                  aria-label={`Excluir profissão ${p.name}`}
                  className="rounded-full p-0.5 text-muted-foreground hover:text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-destructive"
                  onClick={() => handleDelete(p)}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </Badge>
            ))}
            {professions.length === 0 && (
              <p className="text-sm text-muted-foreground p-2">
                Nenhuma profissão cadastrada ainda.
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
