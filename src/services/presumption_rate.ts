import pb from '@/lib/pocketbase/client'

export const DEFAULT_PRESUMPTION_RATE = 32

export const getPresumptionRate = async (): Promise<number> => {
  try {
    const config = await pb
      .collection('system_config')
      .getFirstListItem(`key='presumed_profit_rate'`)
    const value = config?.value_number
    return typeof value === 'number' && value > 0 && value <= 100 ? value : DEFAULT_PRESUMPTION_RATE
  } catch {
    return DEFAULT_PRESUMPTION_RATE
  }
}

export const savePresumptionRate = async (rate: number): Promise<void> => {
  try {
    const config = await pb
      .collection('system_config')
      .getFirstListItem(`key='presumed_profit_rate'`)
    await pb.collection('system_config').update(config.id, {
      value_number: rate,
      value_text: 'Percentual de presunção do lucro presumido (serviços)',
    })
  } catch {
    await pb.collection('system_config').create({
      key: 'presumed_profit_rate',
      value_number: rate,
      value_text: 'Percentual de presunção do lucro presumido (serviços)',
    })
  }
}
