migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('revenue')

    // Forma de pagamento: à vista/PIX ou parcelado (cartão/PIX)
    if (!col.fields.getByName('payment_method')) {
      col.fields.add(
        new SelectField({
          name: 'payment_method',
          values: ['avista_pix', 'parcelado_cartao', 'parcelado_pix'],
          maxSelect: 1,
        }),
      )
    }

    // Número de parcelas (obrigatório quando parcelado — validado no formulário e no hook)
    if (!col.fields.getByName('installments')) {
      col.fields.add(new NumberField({ name: 'installments', min: 1, max: 48, onlyInt: true }))
    }

    // Paciente vinculado (usado para calcular parcelas pagas vs. faltantes do plano)
    if (!col.fields.getByName('patient_id')) {
      col.fields.add(
        new RelationField({
          name: 'patient_id',
          collectionId: app.findCollectionByNameOrId('patients').id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }

    // Índice para as consultas de parcelas por paciente/plano
    col.addIndex('idx_revenue_patient', false, 'patient_id', '')

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('revenue')
    try {
      col.removeIndex('idx_revenue_patient')
    } catch (e) {}
    try {
      col.fields.removeByName('patient_id')
    } catch (e) {}
    try {
      col.fields.removeByName('installments')
    } catch (e) {}
    try {
      col.fields.removeByName('payment_method')
    } catch (e) {}
    app.save(col)
  },
)
