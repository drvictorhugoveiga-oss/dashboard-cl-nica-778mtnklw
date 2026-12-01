migrate(
  (app) => {
    const configCol = app.findCollectionByNameOrId('system_config')
    try {
      app.findFirstRecordByData('system_config', 'key', 'presumed_profit_rate')
    } catch (_) {
      const record = new Record(configCol)
      record.set('key', 'presumed_profit_rate')
      record.set('value_number', 32)
      record.set('value_text', 'Percentual de presunção do lucro presumido (serviços)')
      app.save(record)
    }
  },
  (app) => {
    try {
      const record = app.findFirstRecordByData('system_config', 'key', 'presumed_profit_rate')
      app.delete(record)
    } catch (_) {}
  },
)
