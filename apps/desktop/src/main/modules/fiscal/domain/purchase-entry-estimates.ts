import type { NormalizedNfeItem, NormalizedParty } from '@motor/domain'
import { calculateParanaEntryRateDifference, calculateParanaPurchaseIcmsSt, compareDecimals,
  type CalculationInput, type CalculationMemory } from '@motor/tax-engine'
import { normalizedProductDescription } from './product-classification-review'

/** Cenários restritos. A escolha de Revenda autoriza uma estimativa com a hipótese registrada. */
export function estimatePurchaseEntryOutsideCatalog(item: NormalizedNfeItem, supplier: NormalizedParty,
  operationDate: string | undefined, marker: CalculationInput): CalculationMemory | undefined {
  const tax = item.declaredIcms
  const productAmount = item.productAmount
  if (!tax || !productAmount || !operationDate || operationDate < '2026-04-01' || operationDate > '2027-12-31') return undefined
  if ([item.freightAmount, item.insuranceAmount, item.otherAmount, item.discountAmount, tax.fcpStAmount, tax.retainedFcpStAmount]
    .some(value => value !== undefined && compareDecimals(value, '0') !== 0)) return undefined
  const description = normalizedProductDescription(item.description)
  const bedsheet = item.ncm === '63023200' && /\bLENCOL\b/.test(description)
  const sprayer = item.ncm === '96161000' && /^PULVERIZADOR\b/.test(description)
  if ((bedsheet || sprayer) && !item.cest && item.cfop === '6102' && supplier.taxRegimeCode === '3'
    && tax.cst === '00' && tax.originCode === '1' && tax.rate && compareDecimals(tax.rate, '4') === 0
    && tax.baseAmount && compareDecimals(tax.baseAmount, productAmount) === 0) {
    const memory = calculateParanaEntryRateDifference({ operationDate, ...(supplier.state ? { issuerState: supplier.state } : {}),
      recipientState: 'PR', supplierRegime: '3', merchandiseOrigin: '1', baseAmount: tax.baseAmount,
      interstateRate: tax.rate, internalRate: '12', applicationConfirmed: true, baseConfirmed: true })
    return { ...memory, inputs: [marker, ...memory.inputs,
      { name: 'calculationPurpose', value: 'INTERSTATE_ENTRY_RATE_ESTIMATE', source: 'RULE/PR_RICMS_ART16', treatment: 'INCLUDED' },
      { name: 'estimatePremise', value: 'Revenda convencional sem ST ou isenção. Base do ICMS próprio sem IPI e carga interna efetiva de 12%.', source: 'USER_POLICY/DOCUMENT_RESALE', treatment: 'INCLUDED' }] }
  }

  if (item.cfop !== '6106' || supplier.state !== 'SP' || supplier.taxRegimeCode !== '1' || tax.csosn !== '102'
    || (item.ipiAmount !== undefined && compareDecimals(item.ipiAmount, '0') !== 0)) return undefined
  const label = item.ncm === '48211000' && item.cest === '2804700' && /\bETIQUETA TERMICA\b/.test(description)
  const headboard = item.ncm === '94035000' && item.cest === '2806100' && /^CABECEIRA\b/.test(description)
  const sealingStrip = item.ncm === '39269090' && !item.cest && /^FITA DE VEDAO DE PVC\b|^FITA DE VEDACAO DE PVC\b/.test(description)
  const doorToDoor = (label || headboard) && tax.originCode === '0'
  const importedForConstruction = sealingStrip && tax.originCode === '1'
  if (!doorToDoor && !importedForConstruction) return undefined

  const mva = importedForConstruction ? '77.03' : label ? '35.7' : '30'
  const legalBasis = importedForConstruction ? 'Resolução SEFA/PR 571/2019, art. 16, item 17, redação da Resolução 1245/2025'
    : `RICMS/PR, Anexo IX, art. 114, § 1º; Resolução SEFA/PR 571/2019, art. 20, ${label ? 'VII, item 12' : 'X'}`
  const premise = importedForConstruction
    ? 'Revenda como material de construção no CEST 10.020.00. Mercadoria importada sujeita à alíquota interestadual de 4% e MVA original.'
    : `${label ? 'Etiquetas impressas em venda' : 'Cabeceira em venda'} porta a porta. Ausência de preço de tabela ou catálogo prevalente. MVA original e dedução de 12% sobre o valor da operação própria.`
  const memory = calculateParanaPurchaseIcmsSt({ operationDate, issuerState: 'SP', recipientState: 'PR',
    supplierRegime: '1', merchandiseOrigin: tax.originCode!, productAmount, mvaMode: 'ORIGINAL', originalMvaPercent: mva,
    internalRate: '19.5', ownOperationRate: importedForConstruction ? '4' : '12',
    simpleDeductionBase: productAmount, simpleDeductionConfirmed: true,
    simpleImportAtFourPercent: importedForConstruction, applicationConfirmed: true })
  const assumedCest: CalculationInput[] = importedForConstruction
    ? [{ name: 'originalXmlCest', value: 'ABSENT', source: 'XML/CEST', treatment: 'EXCLUDED' },
      { name: 'assumedCest', value: '1002000', source: 'RULE/PR_571_ART16', treatment: 'INCLUDED' }]
    : []
  return { ...memory, ...(memory.rule ? { rule: { ...memory.rule, legalBasis: `${memory.rule.legalBasis}; ${legalBasis}` } } : {}),
    inputs: [marker, ...memory.inputs.map(input => ({ ...input, source: input.source === 'CONFIRMED_CONTEXT' ? 'USER_POLICY/DOCUMENT_RESALE' : input.source })),
      { name: 'calculationPurpose', value: 'INTERSTATE_ENTRY_ST_ESTIMATE', source: 'USER_POLICY/DOCUMENT_RESALE', treatment: 'INCLUDED' },
      { name: 'estimatePremise', value: premise, source: 'USER_POLICY/DOCUMENT_RESALE', treatment: 'INCLUDED' }, ...assumedCest] }
}
