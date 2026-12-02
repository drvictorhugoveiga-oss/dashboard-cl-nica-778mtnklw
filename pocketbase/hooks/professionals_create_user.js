/**
 * Cria um usuário de acesso (coleção users) já com o papel escolhido (admin/staff)
 * e vincula a conta ao registro do profissional correspondente.
 *
 * Rota autenticada: apenas usuários com role = 'admin' podem chamá-la.
 * A senha nunca trafega de volta e é validada no servidor (mínimo 8 caracteres).
 */
routerAdd(
  'POST',
  '/backend/v1/professionals/create-user',
  (e) => {
    const auth = e.auth
    if (!auth || auth.getString('role') !== 'admin') {
      throw new ForbiddenError('Apenas administradores podem criar usuários de acesso.')
    }

    const body = e.requestInfo().body || {}
    const name = String(body.name || '').trim()
    const email = String(body.email || '')
      .trim()
      .toLowerCase()
    const password = String(body.password || '')
    const role = String(body.role || '')
    const professionalId = String(body.professional_id || '').trim()
    const phone = String(body.phone || '').trim()

    if (!name) throw new BadRequestError('Nome do usuário é obrigatório.')
    if (!email) throw new BadRequestError('Email do usuário é obrigatório.')
    if (!password || password.length < 8)
      throw new BadRequestError('A senha deve ter pelo menos 8 caracteres.')
    if (role !== 'admin' && role !== 'staff')
      throw new BadRequestError('Papel inválido: escolha admin ou staff.')

    // role_id: vincula à coleção roles (admin/staff), se existirem
    let roleId = ''
    try {
      const roleRec = $app.findFirstRecordByFilter('roles', `name = '${role}'`)
      roleId = roleRec.id
    } catch (_) {
      roleId = ''
    }

    // E-mail já existe? erro amigável, sem duplicar
    try {
      $app.findAuthRecordByEmail('users', email)
      throw new BadRequestError('Já existe um usuário com este email.', {
        email: 'Já existe um usuário com este email.',
      })
    } catch (err) {
      if (err instanceof BadRequestError) throw err
      // não encontrado: segue para criar
    }

    const usersCol = $app.findCollectionByNameOrId('users')
    const user = new Record(usersCol)
    user.setEmail(email)
    user.setPassword(password)
    user.set('name', name)
    user.set('role', role)
    user.setVerified(true)
    if (roleId) user.set('role_id', roleId)
    if (phone) user.set('phone', phone)
    user.set('status', 'active')
    user.set('created_by', auth.id)

    $app.save(user)

    // Vincula o profissional ao usuário criado (padrão existente: professionals.user_id)
    if (professionalId) {
      try {
        const prof = $app.findRecordById('professionals', professionalId)
        prof.set('user_id', user.id)
        $app.save(prof)
      } catch (err) {
        // profissional não encontrado: usuário fica criado, sem vínculo
        console.log('profissional não encontrado para vínculo:', professionalId)
      }
    }

    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const audit = new Record(auditCol)
      audit.set('user_id', auth.id)
      audit.set('action', 'create_user')
      audit.set('resource', 'professionals')
      audit.set('resource_id', professionalId || user.id)
      audit.set('status', 'success')
      audit.set('details', JSON.stringify({ created_user_id: user.id, role: role }))
      $app.saveNoValidate(audit)
    } catch (_) {}

    return e.json(200, {
      user_id: user.id,
      email: user.email,
      name: user.getString('name'),
      role: role,
    })
  },
  'users',
)
