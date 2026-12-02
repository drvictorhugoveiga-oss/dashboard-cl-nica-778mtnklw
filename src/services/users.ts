import pb from '@/lib/pocketbase/client'

export interface User {
  id: string
  name: string
  email: string
  role?: string
}

export const getUsers = () => {
  return pb.collection('users').getFullList<User>({
    sort: 'name',
  })
}

export interface CreateUserWithRolePayload {
  name: string
  email: string
  password: string
  role: 'admin' | 'staff'
  professional_id?: string
  phone?: string
}

export interface CreateUserWithRoleResult {
  user_id: string
  email: string
  name: string
  role: string
}

/**
 * Cria um usuário de acesso (conta de login) já com o papel escolhido e o vincula
 * ao profissional. A criação acontece no backend (pb_hooks), que valida que o
 * chamador é admin — o token da sessão autentica a chamada.
 */
export const createUserWithRole = async (
  payload: CreateUserWithRolePayload,
): Promise<CreateUserWithRoleResult> => {
  return pb.send('/backend/v1/professionals/create-user', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
