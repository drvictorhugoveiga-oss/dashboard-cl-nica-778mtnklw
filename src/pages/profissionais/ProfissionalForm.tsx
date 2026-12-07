import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createProfessional, updateProfessional } from '@/services/professionals'
import { createUserWithRole, getUsers, User } from '@/services/users'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { extractFieldErrors } from '@/lib/pocketbase/errors'
import { Switch } from '@/components/ui/switch'
import { AlertCircle, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useProfessions } from '@/hooks/useProfessions'

const formSchema = z
  .object({
    name: z.string().min(1, 'Nome é obrigatório'),
    specialty: z.string().min(1, 'Profissão é obrigatória'),
    email: z.string().optional(),
    phone: z.string().min(1, 'Telefone é obrigatório'),
    pix_key: z.string().optional(),
    status: z.enum(['active', 'inactive']),
    user_id: z.string().optional(),
    give_access: z.boolean().default(false).optional(),
    access_role: z.enum(['admin', 'staff']).default('staff').optional(),
    password: z.string().optional().or(z.literal('')),
    confirm_password: z.string().optional().or(z.literal('')),
  })
  .superRefine((values, ctx) => {
    // Acesso à plataforma marcado: e-mail e senha se tornam obrigatórios
    if (values.give_access) {
      if (!values.email || !values.email.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['email'],
          message: 'Email é obrigatório para dar acesso',
        })
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['email'],
          message: 'Formato de email inválido',
        })
      }
      if (!values.password || values.password.length < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['password'],
          message: 'Informe a senha inicial (mínimo 8 caracteres)',
        })
      }
      if (values.password && values.password !== values.confirm_password) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirm_password'],
          message: 'As senhas não coincidem',
        })
      }
    }
  })

type FormValues = z.infer<typeof formSchema>

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: any | null
}

export function ProfissionalForm({ open, onOpenChange, item }: Props) {
  const { toast } = useToast()
  const { usuario } = useAuth()
  const isAdmin = usuario?.role === 'admin' || usuario?.role_name === 'admin'
  const [users, setUsers] = useState<User[]>([])
  const [submitting, setSubmitting] = useState(false)
  const { professions } = useProfessions()

  useEffect(() => {
    if (open) {
      getUsers().then(setUsers).catch(console.error)
    }
  }, [open])

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      name: '',
      specialty: '',
      email: '',
      phone: '',
      pix_key: '',
      status: 'active',
      user_id: '',
      give_access: false,
      access_role: 'staff',
      password: '',
      confirm_password: '',
    },
    mode: 'onTouched',
  })

  useEffect(() => {
    if (open) {
      if (item) {
        form.reset({
          name: item.name || '',
          specialty: item.specialty || '',
          email: item.email || '',
          phone: item.phone || '',
          pix_key: item.pix_key || '',
          status: item.status || 'active',
          user_id: item.user_id || '',
          give_access: false,
          access_role: 'staff',
          password: '',
          confirm_password: '',
        })
      } else {
        form.reset({
          name: '',
          specialty: '',
          email: '',
          phone: '',
          pix_key: '',
          status: 'active',
          user_id: '',
          give_access: false,
          access_role: 'staff',
          password: '',
          confirm_password: '',
        })
      }
    }
  }, [open, item, form])

  const onSubmit = async (values: FormValues) => {
    if (submitting) return
    setSubmitting(true)
    try {
      const payload: Record<string, unknown> = {
        name: values.name,
        specialty: values.specialty,
        phone: values.phone,
        pix_key: values.pix_key || '',
        status: values.status,
        user_id: values.user_id || '',
      }
      const wantsAccess = isAdmin && !item && values.give_access
      // Email no cadastro clínico: só é enviado quando o profissional terá acesso
      if (wantsAccess) {
        payload.email = values.email
      }

      if (item) {
        await updateProfessional(item.id, payload)
        toast({
          title: 'Profissional atualizado com sucesso',
          className: 'bg-success text-success-foreground',
          duration: 3000,
        })
      } else {
        // 1. Cria o profissional (cadastro clínico)
        const created = await createProfessional(payload)
        // 2. Se admin marcou "dar acesso", cria o usuário no backend já com o papel escolhido
        if (wantsAccess) {
          await createUserWithRole({
            name: values.name,
            email: values.email!,
            password: values.password!,
            role: values.access_role === 'admin' ? 'admin' : 'staff',
            professional_id: created.id,
            phone: values.phone,
          })
        }
        toast({
          title: wantsAccess
            ? 'Profissional criado com acesso ao sistema'
            : 'Profissional criado com sucesso',
          className: 'bg-success text-success-foreground',
          duration: 3000,
        })
      }
      onOpenChange(false)
    } catch (err: any) {
      const fieldErrors = extractFieldErrors(err)
      Object.keys(fieldErrors).forEach((key) =>
        form.setError(key as any, { message: fieldErrors[key] }),
      )
      const friendly =
        fieldErrors.email ||
        (typeof err?.response?.message === 'string' ? err.response.message : '') ||
        (typeof err?.message === 'string' ? err.message : '')
      toast({
        title: 'Erro ao salvar profissional',
        description: friendly && !fieldErrors.email ? friendly : undefined,
        variant: 'destructive',
        duration: 5000,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const renderInput = (field: any, fieldState: any, placeholder: string, type = 'text') => {
    const hasError = !!fieldState.error
    const isSuccess = fieldState.isDirty && !hasError && field.value

    return (
      <div className="relative">
        <Input
          type={type}
          placeholder={placeholder}
          {...field}
          className={cn(
            'h-10 transition-colors',
            hasError && 'border-destructive focus-visible:ring-destructive pr-10',
            isSuccess && 'border-success focus-visible:ring-success pr-10',
          )}
        />
        {hasError && (
          <AlertCircle className="absolute right-3 top-3 size-4 text-destructive animate-fade-in" />
        )}
        {isSuccess && (
          <Check className="absolute right-3 top-3 size-4 text-success animate-fade-in" />
        )}
      </div>
    )
  }

  const giveAccess = form.watch('give_access')
  const showAccessSection = isAdmin && !item && giveAccess

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] rounded-lg p-6 data-[state=open]:animate-fade-in duration-200 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {item ? 'Editar Profissional' : 'Novo Profissional'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Formulário para adicionar ou editar profissional
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel className="text-sm">Nome</FormLabel>
                  <FormControl>{renderInput(field, fieldState, 'Nome completo')}</FormControl>
                  <FormMessage className="text-xs text-destructive" />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="specialty"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel className="text-sm">Profissão</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger
                        className={cn(
                          'h-10',
                          fieldState.error && 'border-destructive focus-visible:ring-destructive',
                        )}
                        aria-label="Profissão do profissional"
                      >
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {professions.map((p) => (
                        <SelectItem key={p.id} value={p.name}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage className="text-xs text-destructive" />
                </FormItem>
              )}
            />
            {isAdmin && !item && (
              <FormField
                control={form.control}
                name="give_access"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm h-14">
                    <FormLabel className="cursor-pointer text-sm">
                      Dar acesso à plataforma
                    </FormLabel>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
            {showAccessSection && (
              <div className="rounded-lg border p-4 space-y-4 bg-slate-50/60">
                <p className="text-sm font-medium">Acesso ao sistema</p>
                <p className="text-xs text-muted-foreground -mt-2">
                  Uma conta de usuário será criada automaticamente no backend, já com o papel
                  escolhido. O profissional usará o email e a senha abaixo para entrar.
                </p>
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field, fieldState }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Email</FormLabel>
                      <FormControl>
                        {renderInput(field, fieldState, 'email@exemplo.com', 'email')}
                      </FormControl>
                      <FormMessage className="text-xs text-destructive" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="access_role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Papel do usuário</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'staff'}>
                        <FormControl>
                          <SelectTrigger className="h-10">
                            <SelectValue placeholder="Selecione o papel" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="staff">Staff</SelectItem>
                          <SelectItem value="admin">Admin</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage className="text-xs text-destructive" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Senha inicial</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="Mínimo de 8 caracteres"
                          autoComplete="new-password"
                          {...field}
                          className="h-10"
                        />
                      </FormControl>
                      <FormMessage className="text-xs text-destructive" />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="confirm_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Confirmar senha</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          placeholder="Repita a senha inicial"
                          autoComplete="new-password"
                          {...field}
                          className="h-10"
                        />
                      </FormControl>
                      <FormMessage className="text-xs text-destructive" />
                    </FormItem>
                  )}
                />
              </div>
            )}
            <FormField
              control={form.control}
              name="phone"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel className="text-sm">Telefone</FormLabel>
                  <FormControl>
                    {renderInput(field, fieldState, '(11) 99999-9999', 'tel')}
                  </FormControl>
                  <FormMessage className="text-xs text-destructive" />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="pix_key"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel className="text-sm">Chave Pix (Opcional)</FormLabel>
                  <FormControl>
                    {renderInput(field, fieldState, 'CPF, Email, Celular ou Chave Aleatória')}
                  </FormControl>
                  <FormMessage className="text-xs text-destructive" />
                </FormItem>
              )}
            />
            {isAdmin && (
              <FormField
                control={form.control}
                name="user_id"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel className="text-sm">Vincular Usuário (Opcional)</FormLabel>
                    <Select
                      onValueChange={(val) => field.onChange(val === 'none' ? '' : val)}
                      value={field.value || 'none'}
                    >
                      <FormControl>
                        <SelectTrigger
                          className={cn(
                            'h-10',
                            fieldState.error && 'border-destructive focus-visible:ring-destructive',
                          )}
                        >
                          <SelectValue placeholder="Nenhum usuário vinculado" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Nenhum usuário vinculado</SelectItem>
                        {users.map((user) => (
                          <SelectItem key={user.id} value={user.id}>
                            {user.name || user.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-xs text-destructive" />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm h-14">
                  <FormLabel className="cursor-pointer text-sm">Profissional Ativo</FormLabel>
                  <FormControl>
                    <Switch
                      checked={field.value === 'active'}
                      onCheckedChange={(checked) => field.onChange(checked ? 'active' : 'inactive')}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                className="text-muted-foreground"
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-success hover:bg-success/90 text-success-foreground"
              >
                {submitting ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
