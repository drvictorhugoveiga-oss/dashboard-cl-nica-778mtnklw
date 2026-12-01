import pb from '@/lib/pocketbase/client'

export type FinanceCategoryKind = 'revenue' | 'operational' | 'professional'

export interface FinanceCategory {
  id: string
  name: string
  kind: FinanceCategoryKind
  created?: string
  updated?: string
}

export const KIND_LABELS: Record<FinanceCategoryKind, string> = {
  revenue: 'Ganhos',
  operational: 'Custos Operacionais',
  professional: 'Custos Profissionais',
}

export const DEFAULT_CATEGORIES: Record<FinanceCategoryKind, string[]> = {
  revenue: ['Consultas', 'Planos', 'Particulares', 'Outros'],
  operational: [
    'Aluguel',
    'Utilidades',
    'Materiais',
    'Manutenção',
    'Pessoal',
    'Marketing',
    'Impostos',
    'Outros',
  ],
  professional: ['Repasse', 'Pró-labore', 'Encargos', 'Outros'],
}

export async function getFinanceCategories(kind?: FinanceCategoryKind): Promise<FinanceCategory[]> {
  const filter = kind ? `kind='${kind}'` : ''
  const list = await pb.collection('finance_categories').getFullList({ filter, sort: 'name' })
  return list as unknown as FinanceCategory[]
}

export async function createFinanceCategory(name: string, kind: FinanceCategoryKind) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Informe o nome da categoria')
  try {
    return await pb.collection('finance_categories').create({ name: trimmed, kind })
  } catch (err: any) {
    if (err?.response?.data?.name?.code === 'validation_not_unique') {
      throw new Error('Já existe uma categoria com este nome neste tipo')
    }
    throw err
  }
}

export async function deleteFinanceCategory(id: string) {
  return pb.collection('finance_categories').delete(id)
}
