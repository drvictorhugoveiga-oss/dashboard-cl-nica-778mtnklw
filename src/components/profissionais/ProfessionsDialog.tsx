import { useState } from 'react'
import { Check, Edit2, Loader2, Plus, Stethoscope, Trash2, X } from 'lucide-react'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import { useProfessions } from '@/hooks/useProfessions'
import {
  createProfession,
  updateProfession,
  deleteProfession,
  isProfessionInUse,
  type Profession,
} from '@/services/professions'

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
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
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
        description: e?.message || 'Não foi possível cadastrar a profissão.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (p: Profession) => {
    setEditingId(p.id)
    setEditingName(p.name)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditingName('')
  }

  const handleSaveEdit = async (p: Profession) => {
    const name = editingName.trim()
    if (!name) {
      toast({ title: 'Informe o nome da profissão', variant: 'destructive' })
      return
    }
    if (
      professions.some((item) => item.id !== p.id && item.name.toLowerCase() === name.toLowerCase())
    ) {
      toast({ title: 'Já existe outra profissão com este nome', variant: 'destructive' })
      return
    }
    if (name === p.name) {
      cancelEdit()
      return
    }

    setActionLoadingId(p.id)
    try {
      await updateProfession(p.id, name)
      cancelEdit()
      refresh()
      toast({ title: 'Profissão renomeada com sucesso' })
    } catch (e: any) {
      toast({
        title: 'Erro ao renomear profissão',
        description: e?.message || 'Não foi possível renomear a profissão.',
        variant: 'destructive',
      })
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleDelete = async (profession: Profession) => {
    setActionLoadingId(profession.id)
    try {
      const inUse = await isProfessionInUse(profession.name)
      if (inUse) {
        toast({
          title: 'Profissão em uso',
          description: `A profissão "${profession.name}" não pode ser excluída pois está associada a um ou mais profissionais cadastrados.`,
          variant: 'destructive',
          duration: 5000,
        })
        return
      }

      await deleteProfession(profession.id)
      refresh()
      toast({ title: 'Profissão excluída com sucesso' })
    } catch (e: any) {
      toast({
        title: 'Erro ao excluir profissão',
        description: e?.message || 'Não foi possível excluir a profissão.',
        variant: 'destructive',
      })
    } finally {
      setActionLoadingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Stethoscope className="size-5 text-primary" aria-hidden="true" />
            Profissões
          </DialogTitle>
          <DialogDescription>
            Gerencie as profissões cadastradas no sistema (criar, renomear ou excluir). Profissões
            associadas a profissionais cadastrados não podem ser excluídas.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="nova-profissao">Nova profissão</Label>
          <div className="flex gap-2">
            <Input
              id="nova-profissao"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Psicopedagogia"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAdd()
                }
              }}
            />
            <Button type="button" onClick={handleAdd} disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="size-4" aria-hidden="true" />
              )}
              Adicionar
            </Button>
          </div>
        </div>

        <div className="space-y-1">
          <Label>Profissões cadastradas ({professions.length})</Label>
          <ScrollArea className="h-64 rounded-md border p-2">
            <ul className="space-y-1.5 p-1" role="list">
              {professions.map((p) => {
                const isEditing = editingId === p.id
                const isLoading = actionLoadingId === p.id

                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-md bg-muted/40 hover:bg-muted/70 transition-colors border"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-2 flex-1">
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="h-8 text-sm"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleSaveEdit(p)
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              cancelEdit()
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                          aria-label={`Salvar alteração da profissão ${p.name}`}
                          disabled={isLoading}
                          onClick={() => handleSaveEdit(p)}
                        >
                          {isLoading ? (
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="size-4" aria-hidden="true" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-8 text-muted-foreground hover:text-foreground"
                          aria-label="Cancelar edição"
                          disabled={isLoading}
                          onClick={cancelEdit}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <span className="text-sm font-medium truncate flex-1">{p.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 text-muted-foreground hover:text-primary"
                            aria-label={`Renomear profissão ${p.name}`}
                            disabled={isLoading}
                            onClick={() => startEdit(p)}
                          >
                            <Edit2 className="size-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            aria-label={`Excluir profissão ${p.name}`}
                            disabled={isLoading}
                            onClick={() => handleDelete(p)}
                          >
                            {isLoading ? (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            )}
                          </Button>
                        </div>
                      </>
                    )}
                  </li>
                )
              })}

              {professions.length === 0 && (
                <li className="text-sm text-muted-foreground p-3 text-center">
                  Nenhuma profissão cadastrada ainda.
                </li>
              )}
            </ul>
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
