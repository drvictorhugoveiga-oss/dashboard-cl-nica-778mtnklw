migrate(
  (app) => {
    // 1) patients: campo livre de descrições/observações
    const patients = app.findCollectionByNameOrId('patients')
    if (!patients.fields.getByName('notes')) {
      patients.fields.add(new TextField({ name: 'notes' }))
      app.save(patients)
    }

    // 2) revenue: campos para parcelas subsequentes
    const revenue = app.findCollectionByNameOrId('revenue')
    if (!revenue.fields.getByName('group_id')) {
      revenue.fields.add(new TextField({ name: 'group_id' }))
    }
    if (!revenue.fields.getByName('installment_no')) {
      revenue.fields.add(new NumberField({ name: 'installment_no', onlyInt: true, min: 1 }))
    }
    app.save(revenue)

    // Backfill idempotente: registros antigos viram "parcela única" (grupo próprio)
    app
      .db()
      .newQuery("UPDATE revenue SET group_id = id WHERE group_id = '' OR group_id IS NULL")
      .execute()
    app
      .db()
      .newQuery(
        'UPDATE revenue SET installment_no = 1 WHERE installment_no IS NULL OR installment_no = 0',
      )
      .execute()
  },
  (app) => {
    const patients = app.findCollectionByNameOrId('patients')
    if (patients.fields.getByName('notes')) {
      patients.fields.removeByName('notes')
      app.save(patients)
    }

    const revenue = app.findCollectionByNameOrId('revenue')
    if (revenue.fields.getByName('group_id')) {
      revenue.fields.removeByName('group_id')
    }
    if (revenue.fields.getByName('installment_no')) {
      revenue.fields.removeByName('installment_no')
    }
    app.save(revenue)
  },
)
