/**
 * Cálculos de Lucro Real e Lucro Presumido (regimes tributários brasileiros).
 *
 * Lucro Real: Receita Bruta − custos (operacionais + profissionais) − impostos efetivamente
 * lançados no mês (categoria "Impostos" das saídas operacionais).
 *
 * Lucro Presumido (simulação): base de presunção = Receita Bruta × % de presunção (padrão 32%,
 * típico de serviços médicos). IRPJ = 15% da base presumida + 10% adicional sobre a parte da base
 * que exceder R$ 20.000/mês. CSLL = 9% sobre base presumida com presunção de 12% para CSLL.
 * Lucro Presumido = Receita Bruta − custos − impostos presumidos.
 */

export const IRPJ_RATE = 0.15
export const IRPJ_ADDITIONAL_RATE = 0.1
export const IRPJ_ADDITIONAL_THRESHOLD = 20000
export const CSLL_RATE = 0.09
export const CSLL_PRESUMPTION_RATE = 0.12

export interface LucroRealResult {
  grossRevenue: number
  totalCosts: number
  taxesPaid: number
  realProfit: number
}

export interface LucroPresumidoResult {
  grossRevenue: number
  totalCosts: number
  presumptionRate: number
  taxableBase: number
  irpj: number
  csll: number
  totalPresumedTaxes: number
  presumedProfit: number
}

export function computeLucroReal(
  grossRevenue: number,
  operationalCosts: number,
  professionalCosts: number,
  taxesPaid: number,
): LucroRealResult {
  const totalCosts = operationalCosts + professionalCosts
  return {
    grossRevenue,
    totalCosts,
    taxesPaid,
    realProfit: grossRevenue - totalCosts - taxesPaid,
  }
}

export function computeLucroPresumido(
  grossRevenue: number,
  operationalCosts: number,
  professionalCosts: number,
  presumptionRate: number,
): LucroPresumidoResult {
  const totalCosts = operationalCosts + professionalCosts
  const rate = Math.min(Math.max(presumptionRate, 0), 100) / 100
  const taxableBase = grossRevenue * rate
  const irpjBasePortion = Math.max(taxableBase - IRPJ_ADDITIONAL_THRESHOLD, 0)
  const irpj = taxableBase * IRPJ_RATE + irpjBasePortion * IRPJ_ADDITIONAL_RATE
  const csllBase = grossRevenue * rate * CSLL_PRESUMPTION_RATE
  const csll = csllBase * CSLL_RATE
  const totalPresumedTaxes = irpj + csll
  return {
    grossRevenue,
    totalCosts,
    presumptionRate: rate * 100,
    taxableBase,
    irpj,
    csll,
    totalPresumedTaxes,
    presumedProfit: grossRevenue - totalCosts - totalPresumedTaxes,
  }
}
