import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Check,
  Edit2,
  Loader2,
  Plus,
  Stethoscope,
  Trash2,
  Users,
  DollarSign,
  X,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useProfessions } from '@/hooks/useProfessions'
import {
  createProfession,
  updateProfession,
  deleteProfession,
  isProfessionInUse,
  type Profession,
} from '@/services/professions'
import { ProfissionaisList } from './profissionais/ProfissionaisList'
import { CustosList } from './profissionais/CustosList'

function ProfissoesTab() {
  const { professions, refresh, loading } = useProfessions()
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
      toast({ title: 'Profissão adicionada com sucesso' })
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
          description: `A profissão "${profession.name}" está associada a profissionais cadastrados e não pode ser excluída.`,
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
    <Card className="max-w-3xl">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Stethoscope className="size-5 text-primary" aria-hidden="true" />
          <CardTitle>Gerenciar Profissões</CardTitle>
        </div>
        <CardDescription>
          Cadastre novas profissões ou renomeie as existentes. Profissões que estejam vinculadas a
          profissionais cadastrados não podem ser excluídas para manter a integridade dos dados.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="nova-profissao-tab">Nova profissão</Label>
          <div className="flex gap-2 max-w-md">
            <Input
              id="nova-profissao-tab"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Assessor de comunicações"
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

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Profissões disponíveis ({professions.length})</Label>
            {loading && (
              <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          <ScrollArea className="h-80 rounded-md border p-3">
            <ul className="space-y-2" role="list">
              {professions.map((p) => {
                const isEditing = editingId === p.id
                const isLoading = actionLoadingId === p.id

                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-md bg-muted/40 hover:bg-muted/70 transition-colors border"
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
                            className="size-8 text-muted-foreground hover:text-primary"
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
                            className="size-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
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

              {professions.length === 0 && !loading && (
                <li className="text-sm text-muted-foreground p-4 text-center">
                  Nenhuma profissão cadastrada.
                </li>
              )}
            </ul>
          </ScrollArea>
        </div>
      </CardContent>
    </Card>
  )
}

/** Módulo Profissionais: equipe, custos por plano e gerenciamento de profissões */
export default function Profissionais() {
  const [selectedProfId, setSelectedProfId] = useState<string>('')
  const [activeTab, setActiveTab] = useState<'geral' | 'profissoes'>('geral')

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profissionais e Custos</h1>
        <p className="text-muted-foreground mt-1">
          Gerencie a equipe clínica, as profissões e defina os custos de atendimento por plano.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as 'geral' | 'profissoes')}
        className="space-y-6"
      >
        <TabsList>
          <TabsTrigger value="geral" className="gap-2">
            <Users className="size-4" aria-hidden="true" />
            Equipe e Custos
          </TabsTrigger>
          <TabsTrigger value="profissoes" className="gap-2">
            <Stethoscope className="size-4" aria-hidden="true" />
            Profissões
          </TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Users className="size-5 text-primary" aria-hidden="true" />
                  Profissionais
                </h2>
              </div>
              <ProfissionaisList selectedProfId={selectedProfId} onSelectProf={setSelectedProfId} />
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <DollarSign className="size-5 text-primary" aria-hidden="true" />
                  Custos por Plano
                </h2>
              </div>
              <CustosList selectedProfId={selectedProfId} onSelectProf={setSelectedProfId} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="profissoes">
          <ProfissoesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
