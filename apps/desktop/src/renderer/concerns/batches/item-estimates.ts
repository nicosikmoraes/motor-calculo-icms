import type { ItemCalculationSummary } from '@motor/contracts'

export function itemEstimatePremise(calculation: ItemCalculationSummary): string | undefined {
  const read = (name: string) => calculation.inputs.find(input => input.name === name)?.value
  const premise = read('estimatePremise') || read('estimateOperation')
  if (premise) return premise
  const cest = read('assumedCest')
  const ncm = read('assumedNcm')
  return [
    cest ? `CEST ${cest} assumido pela descrição do produto.` : '',
    ncm ? `NCM ${ncm} assumido para a estimativa.` : '',
  ].filter(Boolean).join(' ') || undefined
}
