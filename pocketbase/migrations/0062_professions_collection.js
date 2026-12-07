migrate(
  (app) => {
    // 1. Nova coleção "professions": fonte única das profissões do módulo Profissionais.
    //    Idempotente: se já existe, apenas reutiliza.
    let professions
    try {
      professions = app.findCollectionByNameOrId('professions')
    } catch (e) {
      professions = new Collection({
        name: 'professions',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.role = 'admin'",
        updateRule: "@request.auth.role = 'admin'",
        deleteRule: "@request.auth.role = 'admin'",
        fields: [
          {
            name: 'name',
            type: 'text',
            required: true,
            min: 1,
            max: 100,
          },
          {
            name: 'created',
            type: 'autodate',
            onCreate: true,
            onUpdate: false,
          },
          {
            name: 'updated',
            type: 'autodate',
            onCreate: true,
            onUpdate: true,
          },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_professions_name ON professions (name)'],
      })
      app.save(professions)
    }

    // 2. Seed: as profissões fixadas hoje nos selects do formulário + "Assessor de comunicações".
    //    Idempotente: só cria se não existir registro com o mesmo nome.
    const seed = [
      'Enfermagem',
      'Fisioterapia',
      'Fonoaudiologia',
      'Medicina',
      'Nutrição',
      'Psicologia',
      'Assessor de comunicações',
    ]
    for (const name of seed) {
      try {
        app.findFirstRecordByFilter(professions, `name='${name}'`)
      } catch (e) {
        const rec = new Record(professions)
        rec.set('name', name)
        app.save(rec)
      }
    }

    // 3. professionals.specialty deixa de ser select (que travava a lista de opções no schema)
    //    e vira texto livre — registros antigos mantêm exatamente o valor gravado,
    //    mesmo depois de a profissão sair da lista de seleção.
    const professionals = app.findCollectionByNameOrId('professionals')
    try {
      professionals.fields.removeByName('specialty')
    } catch (e) {}
    professionals.fields.add(new TextField({ name: 'specialty', max: 100 }))
    app.save(professionals)

    // 4. Backfill: profissionais existentes com specialty vazio herdam o valor gravado
    //    originalmente (o select só tinha as 6 profissões abaixo).
    const map = {
      enfermagem: 'Enfermagem',
      fisioterapia: 'Fisioterapia',
      fonoaudiologia: 'Fonoaudiologia',
      medicina: 'Medicina',
      nutrição: 'Nutrição',
      psicologia: 'Psicologia',
    }
    const existing = app.findRecordsByFilter('professionals', "specialty != ''", '', 0, 0)
    for (const rec of existing) {
      const val = rec.getString('specialty')
      const mapped = map[val.toLowerCase()]
      if (mapped && val !== mapped) {
        rec.set('specialty', mapped)
        app.save(rec)
      }
    }

    // 5. Seed do profissional pedido pelo usuário — sem acesso à plataforma (user_id vazio).
    //    Idempotente: só cria se não existir profissional com esse nome.
    try {
      app.findFirstRecordByFilter('professionals', "name='Mateus Moreira Morais'")
    } catch (e) {
      const rec = new Record(app.findCollectionByNameOrId('professionals'))
      rec.set('name', 'Mateus Moreira Morais')
      rec.set('specialty', 'Assessor de comunicações')
      rec.set('status', 'active')
      rec.set('user_id', '')
      app.save(rec)
    }
  },
  (app) => {
    // Reverte: remove a coleção nova e restaura o select original de specialty.
    try {
      const professions = app.findCollectionByNameOrId('professions')
      app.delete(professions)
    } catch (e) {}

    const professionals = app.findCollectionByNameOrId('professionals')
    try {
      professionals.fields.removeByName('specialty')
    } catch (e) {}
    professionals.fields.add(
      new SelectField({
        name: 'specialty',
        required: true,
        maxSelect: 1,
        values: [
          'enfermagem',
          'fisioterapia',
          'fonoaudiologia',
          'medicina',
          'nutrição',
          'psicologia',
        ],
      }),
    )
    app.save(professionals)
  },
)
