// Garante a categoria "Impostos" (kind "operational") na coleção finance_categories,
// para que ela esteja sempre disponível como opção de categoria nos lançamentos de
// saída (aba Saídas do módulo Finanças). Idempotente: só cria se não existir.
migrate(
  (app) => {
    let categories
    try {
      categories = app.findCollectionByNameOrId('finance_categories')
    } catch (e) {
      // Coleção ainda não existe nesta cópia do projeto — nada a seedar aqui,
      // a migração 0055 cria a coleção e já seeda "Impostos".
      return
    }
    try {
      app.findFirstRecordByFilter(categories, "name='Impostos' && kind='operational'")
    } catch (e) {
      const rec = new Record(categories)
      rec.set('name', 'Impostos')
      rec.set('kind', 'operational')
      app.save(rec)
    }
  },
  (app) => {
    try {
      const rec = app.findFirstRecordByFilter(
        'finance_categories',
        "name='Impostos' && kind='operational'",
      )
      app.delete(rec)
    } catch (e) {}
  },
)
