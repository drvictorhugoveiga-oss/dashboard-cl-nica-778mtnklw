// Seed das categorias de custos profissionais (idempotente — não duplica se já existir).
// A 0055 cobre os demais tipos; esta garante o kind='professional' em qualquer cópia do projeto.
migrate(
  (app) => {
    let categories
    try {
      categories = app.findCollectionByNameOrId('finance_categories')
    } catch (e) {
      // Coleção ainda não existe — a 0055 cria; aqui não há nada a semear.
      return
    }

    for (const [name, kind] of [
      ['Repasse', 'professional'],
      ['Pró-labore', 'professional'],
      ['Encargos', 'professional'],
      ['Outros', 'professional'],
    ]) {
      try {
        app.findFirstRecordByFilter(categories, `name='${name}' && kind='${kind}'`)
      } catch (e) {
        const rec = new Record(categories)
        rec.set('name', name)
        rec.set('kind', kind)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const categories = app.findCollectionByNameOrId('finance_categories')
      for (const [name, kind] of [
        ['Repasse', 'professional'],
        ['Pró-labore', 'professional'],
        ['Encargos', 'professional'],
        ['Outros', 'professional'],
      ]) {
        try {
          const rec = app.findFirstRecordByFilter(categories, `name='${name}' && kind='${kind}'`)
          app.delete(rec)
        } catch (e) {}
      }
    } catch (e) {}
  },
)
