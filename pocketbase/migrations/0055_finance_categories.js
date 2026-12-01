migrate(
  (app) => {
    // 1. Nova coleção de categorias financeiras (fonte única das opções de categoria).
    //    Idempotente: se já existe (aplicação reenviada), apenas reutiliza.
    let categories
    try {
      categories = app.findCollectionByNameOrId('finance_categories')
    } catch (e) {
      categories = new Collection({
        name: 'finance_categories',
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
            // 'revenue' = Ganhos | 'operational' = Custos Operacionais | 'professional' = Custos Profissionais
            name: 'kind',
            type: 'select',
            required: true,
            values: ['revenue', 'operational', 'professional'],
            maxSelect: 1,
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
        indexes: [
          'CREATE UNIQUE INDEX idx_finance_categories_name_kind ON finance_categories (name, kind)',
        ],
      })
      app.save(categories)
    }

    // 2. Seed: categorias atualmente fixadas nos selects do módulo Finanças
    const seed = [
      // Ganhos (revenue)
      ['Consultas', 'revenue'],
      ['Planos', 'revenue'],
      ['Particulares', 'revenue'],
      ['Outros', 'revenue'],
      // Custos Operacionais (operational_costs)
      ['Aluguel', 'operational'],
      ['Utilidades', 'operational'],
      ['Materiais', 'operational'],
      ['Manutenção', 'operational'],
      ['Pessoal', 'operational'],
      ['Marketing', 'operational'],
      ['Impostos', 'operational'],
      ['Outros', 'operational'],
      // Custos Profissionais (professional_costs)
      ['Repasse', 'professional'],
      ['Pró-labore', 'professional'],
      ['Encargos', 'professional'],
      ['Outros', 'professional'],
    ]
    for (const [name, kind] of seed) {
      try {
        app.findFirstRecordByFilter(categories, `name='${name}' && kind='${kind}'`)
      } catch (e) {
        const rec = new Record(categories)
        rec.set('name', name)
        rec.set('kind', kind)
        app.save(rec)
      }
    }

    // 3. "category" deixa de ser select (que travava a lista de opções no schema)
    //    e vira texto livre — lançamentos antigos mantêm exatamente a categoria gravada,
    //    mesmo depois de a opção sair da lista de seleção.
    const revenue = app.findCollectionByNameOrId('revenue')
    try {
      revenue.fields.removeByName('category')
    } catch (e) {}
    revenue.fields.add(new TextField({ name: 'category', max: 100 }))
    app.save(revenue)

    const opCosts = app.findCollectionByNameOrId('operational_costs')
    try {
      opCosts.fields.removeByName('category')
    } catch (e) {}
    opCosts.fields.add(new TextField({ name: 'category', max: 100 }))
    app.save(opCosts)

    // 4. Custos de profissionais ganham campo de categoria (hoje não existe)
    const profCosts = app.findCollectionByNameOrId('professional_costs')
    if (!profCosts.fields.getByName('category')) {
      profCosts.fields.add(new TextField({ name: 'category', max: 100 }))
      app.save(profCosts)
    }
  },
  (app) => {
    // Reverte: remove a coleção nova e restaura os selects originais
    try {
      const categories = app.findCollectionByNameOrId('finance_categories')
      app.delete(categories)
    } catch (e) {}

    const revenue = app.findCollectionByNameOrId('revenue')
    try {
      revenue.fields.removeByName('category')
    } catch (e) {}
    revenue.fields.add(
      new SelectField({
        name: 'category',
        required: true,
        maxSelect: 1,
        values: ['Consultas', 'Planos', 'Particulares', 'Outros'],
      }),
    )
    app.save(revenue)

    const opCosts = app.findCollectionByNameOrId('operational_costs')
    try {
      opCosts.fields.removeByName('category')
    } catch (e) {}
    opCosts.fields.add(
      new SelectField({
        name: 'category',
        required: false,
        maxSelect: 1,
        values: [
          'Aluguel',
          'Utilidades',
          'Materiais',
          'Manutenção',
          'Pessoal',
          'Marketing',
          'Impostos',
          'Outros',
        ],
      }),
    )
    app.save(opCosts)

    const profCosts = app.findCollectionByNameOrId('professional_costs')
    try {
      profCosts.fields.removeByName('category')
    } catch (e) {}
    app.save(profCosts)
  },
)
