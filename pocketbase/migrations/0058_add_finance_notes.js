// Adiciona o campo de texto "notes" (Observações) em revenue, operational_costs e
// professional_costs. Idempotente: só cria o campo se ele ainda não existir.
migrate(
  (app) => {
    const targets = ['revenue', 'operational_costs', 'professional_costs']
    for (const name of targets) {
      const col = app.findCollectionByNameOrId(name)
      if (!col.fields.getByName('notes')) {
        col.fields.add(new TextField({ name: 'notes', max: 2000 }))
        app.save(col)
      }
    }
  },
  (app) => {
    for (const name of ['revenue', 'operational_costs', 'professional_costs']) {
      const col = app.findCollectionByNameOrId(name)
      const f = col.fields.getByName('notes')
      if (f) {
        col.fields.removeByName('notes')
        app.save(col)
      }
    }
  },
)
