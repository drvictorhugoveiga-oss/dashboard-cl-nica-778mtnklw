import pb from '@/lib/pocketbase/client'

export interface Profession {
  id: string
  name: string
  created?: string
  updated?: string
}

export const getProfessions = (): Promise<Profession[]> => {
  return pb
    .collection('professions')
    .getFullList<Profession>({ sort: 'name' })
    .then((list) => list as unknown as Profession[])
}

export const createProfession = async (name: string): Promise<Profession> => {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Informe o nome da profissão')
  try {
    return (await pb.collection('professions').create({ name: trimmed })) as unknown as Profession
  } catch (err: any) {
    if (err?.response?.data?.name?.code === 'validation_not_unique') {
      throw new Error('Já existe uma profissão com este nome')
    }
    throw err
  }
}

export const updateProfession = async (id: string, name: string): Promise<Profession> => {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Informe o nome da profissão')
  try {
    return (await pb
      .collection('professions')
      .update(id, { name: trimmed })) as unknown as Profession
  } catch (err: any) {
    if (err?.response?.data?.name?.code === 'validation_not_unique') {
      throw new Error('Já existe uma profissão com este nome')
    }
    throw err
  }
}

export const isProfessionInUse = async (professionName: string): Promise<boolean> => {
  const trimmed = professionName.trim()
  if (!trimmed) return false
  const list = await pb.collection('professionals').getList(1, 1, {
    filter: `specialty = "${trimmed.replace(/"/g, '\\"')}"`,
  })
  return list.totalItems > 0
}

export const deleteProfession = (id: string) => {
  return pb.collection('professions').delete(id)
}
