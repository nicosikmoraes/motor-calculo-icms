import type { DocumentPurchaseDecision, ItemCalculationSummary, ItemFiscalAnswers } from '@motor/contracts'
import { paranaInterstateEntryExclusionReason, type NormalizedNfe, type NormalizedNfeItem } from '@motor/domain'

export const RESALE_DEFAULT_NOTICE = 'Revenda presumida por orientação do usuário quando a destinação não estiver confirmada. A premissa não altera os dados do XML nem confirma o enquadramento tributário.'
export const OTHER_PURCHASE_REASON = 'Nota classificada como outro tipo de compra. Fora do cálculo de revenda.'
export const PURCHASE_DESTINATION_PENDING = 'A destinação da nota precisa ser confirmada como Revenda ou Outro tipo.'
export const PURCHASE_DECISION_INPUT = 'documentPurchaseDecision'
export const CONFIRMED_RESALE_ANSWERS = {
  destination: 'RESALE', destinationBasis: 'CONFIRMED', destinationReviewReason: 'Destinação da nota confirmada como revenda.',
} as const satisfies ItemFiscalAnswers

export function readDocumentPurchaseDecision(memory?: Pick<ItemCalculationSummary, 'inputs'>): DocumentPurchaseDecision | undefined {
  const choice = memory?.inputs.find(input => input.name === PURCHASE_DECISION_INPUT)?.value
  return choice === 'RESALE' || choice === 'OTHER' ? choice : undefined
}

export function canReviewPurchaseItem(nfe: NormalizedNfe, item: NormalizedNfeItem, companyCnpj?: string): boolean {
  return nfe.model === '55' && nfe.purposeCode === '1' && item.includedInDocumentTotal !== false
    && !paranaInterstateEntryExclusionReason(nfe, item.cfop, companyCnpj)
}

/** Política solicitada pelo usuário; uma destinação informada sempre tem precedência. */
export function purchaseDestinationAnswers(nfe: NormalizedNfe, answers: ItemFiscalAnswers, companyCnpj?: string): ItemFiscalAnswers {
  const buyer=nfe.operationDirection === '0' ? nfe.issuer : nfe.recipient
  const supplier=nfe.operationDirection === '0' ? nfe.recipient : nfe.issuer
  const purchase = ['0','1'].includes(nfe.operationDirection ?? '') && buyer?.taxId === companyCnpj
    && Boolean(companyCnpj && supplier && supplier.taxId !== companyCnpj)
  return purchase && nfe.finalConsumerIndicator !== '1' && answers.destination === undefined && answers.purchaseDestinationUnknown !== true
    ? Object.fromEntries(Object.entries({ ...answers, destination: 'RESALE', destinationBasis: 'ASSUMED_RESALE' }).sort(([a],[b])=>a<b?-1:a>b?1:0)) as ItemFiscalAnswers : answers
}
