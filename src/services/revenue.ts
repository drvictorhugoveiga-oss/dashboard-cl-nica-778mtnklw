import pb from '@/lib/pocketbase/client'

export type PaymentMethod = 'avista_pix' | 'parcelado_cartao' | 'parcelado_pix'

export interface Revenue {
  id: string
  description: string
  value: number
  date: string
  category: 'Consultas' | 'Planos' | 'Particulares' | 'Outros'
  received_status: boolean
  payment_method?: PaymentMethod | ''
  installments?: number
  installment_no?: number
  group_id?: string
  patient_id?: string
  expand?: { patient_id?: { id: string; name: string } }
  created: string
  updated: string
}

export const getRevenues = async () => {
  return pb.collection('revenue').getFullList<Revenue>({
    sort: '-date',
  })
}

export const createRevenue = async (data: Partial<Revenue>) => {
  return pb.collection('revenue').create<Revenue>(data)
}

export const updateRevenue = async (id: string, data: Partial<Revenue>) => {
  return pb.collection('revenue').update<Revenue>(id, data)
}

export const deleteRevenue = async (id: string) => {
  return pb.collection('revenue').delete(id)
}
