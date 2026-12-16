import { paranaInterstateEntryExclusionReason, isCalculationEligibleCfop, calculationCfopExclusionReason } from '@motor/domain'
import { compareDecimals, paranaStMvaCandidates, specificStSector } from '@motor/tax-engine'
import { buildBatchConsolidation, type ConsolidationDocument } from '@motor/reporting'
import { SqliteCalculationRepository, type SqliteDatabase } from '@motor/database'
import { purchaseStScope } from '../../fiscal/domain/purchase-st-context'
import { conflictEvidence, effectiveProcessingDocument, selectionProblem } from '../../fiscal/adapters/sqlite/conflict-evidence'
import { documentFiscalBlock, documentaryState, readDocumentaryIndex, type DocumentaryIndex } from '../../fiscal/adapters/sqlite/documentary-evidence'
import { holdUnconfirmedPurchaseResult, isAutomaticCalculation, isAutomaticXmlCalculation } from '../../fiscal/domain/automatic-xml-calculation'
import { readItemFiscalAnswers } from '../../fiscal/domain/item-fiscal-answers'
import { canReviewPurchaseItem, OTHER_PURCHASE_REASON, readDocumentPurchaseDecision } from '../../fiscal/domain/purchase-destination-policy'

/** Lê evidências persistidas da organização ativa; não executa cálculo fiscal. */
export function getBatchConsolidation(connection: SqliteDatabase, batchId: string, index?: DocumentaryIndex) {
  return buildBatchConsolidation(batchId, getBatchConsolidationDocuments(connection, batchId, undefined, index))
}

export function getBatchConsolidationDocuments(connection: SqliteDatabase, batchId: string, companyId?: string, evidence = readDocumentaryIndex(connection)): readonly (ConsolidationDocument & { contentHash: string; reviewReason?: string | undefined; resolvedContentHash?: string | undefined; preferredDocumentId?: string | undefined })[] {
  if (!evidence.batches.has(batchId)) throw new Error('Lote não encontrado.')
  const batchDocuments = evidence.documentsByBatch.get(batchId) ?? []
  const documents = companyId ? batchDocuments.filter(document => document.companyId === companyId) : batchDocuments
  const documentArtifacts = evidence.artifactsByBatch.get(batchId) ?? []
  const fiscalBlocks = new Map(documents.map(document => [document.id, documentFiscalBlock(effectiveProcessingDocument(evidence, document), documentArtifacts)]))
  const calculations = new SqliteCalculationRepository(connection)
  const latestCalculations = calculations.latestByDocuments(documents.map(document => document.id))
  return documents.map(document => {
    const nfe = document.normalized
    const company = evidence.companies.get(document.companyId ?? '')
    const issuer = Boolean(company && company.cnpj === nfe.issuer.taxId)
    const recipient = Boolean(company && company.cnpj === nfe.recipient?.taxId)
    const occurrence = evidence.occurrences.get(document.occurrenceId)
    const run = latestCalculations.get(document.id)
    const decision = readDocumentPurchaseDecision(run?.items[0]?.memory)
    const authorized = documentArtifacts.some(artifact => artifact.documentId === document.id
      && artifact.association === 'ASSOCIATED' && artifact.normalized.kind === 'PROTOCOL'
      && artifact.normalized.accessKey === nfe.accessKey && artifact.normalized.environmentCode === nfe.environmentCode
      && artifact.normalized.responseMatches !== false && Boolean(artifact.normalized.protocolNumber)
      && ['100', '150'].includes(artifact.normalized.statusCode ?? ''))
    const lifecycle = documentaryState(evidence, document)
    const documentaryReason = lifecycle.reason
    const resolution = conflictEvidence(evidence, document)
    const chosenEligible = resolution?.selected && !selectionProblem(evidence, document)
    const copies = chosenEligible ? documents.filter(d => d.companyId === document.companyId && d.contentHash === document.contentHash && !selectionProblem(evidence, d))
      .sort((a, b) => (Number(b.id === resolution!.chosenDocumentId) - Number(a.id === resolution!.chosenDocumentId))
        || (evidence.occurrences.get(a.occurrenceId)?.order ?? 0) - (evidence.occurrences.get(b.occurrenceId)?.order ?? 0) || a.id.localeCompare(b.id)) : []
    const policyReason = copies[0] && copies[0].id !== document.id ? `Cópia da versão escolhida. Referência: documento ${copies[0].id}.`
      : chosenEligible ? undefined : !occurrence?.eligibleForTotalsByOccurrencePolicy ? 'Ocorrência duplicada, conflitante ou inelegível para totalização.' : undefined
    return {
      ...(resolution?.status === 'RESOLVED' ? { resolvedContentHash: resolution.chosenContentHash, preferredDocumentId: resolution.chosenDocumentId } : {}),
      batchId, contentHash: document.contentHash, documentId: document.id, accessKey: nfe.accessKey, documentNumber: nfe.number,
      companyId: company?.id, companyName: company?.legalName, issuedAt: nfe.issuedAt,
      perspective: issuer === recipient ? 'UNDETERMINED' : (issuer !== (nfe.operationDirection === '0')) ? 'SALES' : 'PURCHASES',
      environment: nfe.environmentCode === '1' || nfe.environmentCode === '2' ? nfe.environmentCode : 'UNKNOWN',
      authorization: authorized ? 'WITH_PROTOCOL' : 'UNVERIFIED',
      reviewReason: (document.pendingReason === 'OCORRENCIA_INELEGIVEL' ? undefined : fiscalBlocks.get(document.id)) ?? documentaryReason,
      exclusionReason: documentaryReason ?? fiscalBlocks.get(document.id) ?? policyReason ?? (decision === 'OTHER' ? OTHER_PURCHASE_REASON : undefined),
      runId: run?.id, engineVersion: run?.engineVersion,
      items: nfe.items.map(item => {
        const saved = run?.items.find(entry => entry.itemNumber === item.itemNumber)?.memory
        const memory = !decision && saved ? holdUnconfirmedPurchaseResult(nfe, item, company?.cnpj, saved) ?? saved : saved
        const entryExclusion = paranaInterstateEntryExclusionReason(nfe, item.cfop, company?.cnpj)
          ?? (decision === 'RESALE' && !canReviewPurchaseItem(nfe, item, company?.cnpj) ? 'Item fora do total da NF-e.' : undefined)
        if (entryExclusion) return { cfop: item.cfop, itemNumber: item.itemNumber,
          declaredIcms: item.declaredIcms?.amount, declaredIcmsSt: item.declaredIcms?.stAmount, declaredFcpSt: item.declaredIcms?.fcpStAmount,
          declaredFcpStBase: item.declaredIcms?.fcpStBaseAmount, declaredFcpStRate: item.declaredIcms?.fcpStRate, memory,
          exclusionReason: entryExclusion }
        if (memory?.status === 'CALCULATED' && memory.component === 'ICMS_ENTRY' && readItemFiscalAnswers(memory).entryMethod === 'RATE_DIFFERENCE'
          && !['6101','6102'].includes(item.cfop ?? '')) return { cfop: item.cfop, itemNumber: item.itemNumber, memory: { ...memory,
            status: 'PENDING_RULE' as const, reason: 'Amostra grátis, bonificação ou outra remessa exige regra própria de entrada. A simulação anterior está preservada para auditoria.' } }
        if (memory?.status === 'CALCULATED' && !isAutomaticXmlCalculation(memory) && memory.rule?.id !== 'PR_ST_ELECTRONICS_REVOKED'
          && (memory.component ?? memory.result?.component) === 'ICMS_ST') {
          const answers = readItemFiscalAnswers(memory)
          const scope = purchaseStScope(nfe, item, answers, company?.cnpj)
          const regime = scope?.supplier.taxRegimeCode ?? (answers.stSupplierNormalConfirmed ? '3' : undefined)
          const simpleCovered = regime === '1' && (memory.rule?.version ?? 0) >= 5
            && (answers.stSimpleDeductionConfirmed === true || memory.inputs.some(i=>i.name==='calculationPurpose'&&i.value==='INTERSTATE_ENTRY_ST_ESTIMATE')) && ['101','102'].includes(item.declaredIcms?.csosn ?? '')
            && memory.inputs.some(i => i.name === 'mvaMode' && i.value === 'ORIGINAL')
          if (!scope || (regime !== '3' && !simpleCovered) || nfe.finalConsumerIndicator === '1' && decision !== 'RESALE'
            && !(answers.destination === 'RESALE' && answers.destinationBasis === 'CONFIRMED' && answers.destinationReviewReason?.trim()) || scope.buyer.stateRegistrationIndicator === '9'
            || (item.declaredIcms?.cst !== undefined && !['00', '10'].includes(item.declaredIcms.cst))) {
            return { cfop: item.cfop, itemNumber: item.itemNumber, declaredIcms: item.declaredIcms?.amount, declaredIcmsSt: item.declaredIcms?.stAmount, declaredFcpSt: item.declaredIcms?.fcpStAmount,
            declaredFcpStBase: item.declaredIcms?.fcpStBaseAmount, declaredFcpStRate: item.declaredIcms?.fcpStRate,
              memory: { ...memory, status: 'UNSUPPORTED' as const,
                reason: 'A memória de ICMS-ST exige nova conferência da perspectiva da empresa, do regime ou do enquadramento. O resultado anterior está preservado para auditoria.' } }
          }
          const ownRate = memory.inputs.find(i => i.name === 'ownOperationRate')?.value
          const adjustmentRate = memory.inputs.find(i => i.name === 'mvaAdjustmentInternalRate')?.value ?? memory.result?.rate
          const original = memory.inputs.some(i => i.name === 'mvaMode' && i.value === 'ORIGINAL')
          const entryReason = answers.entryMethod !== 'ICMS_ST' ? undefined
            : answers.stBuyerLiabilityConfirmed !== true ? 'Confirme responsabilidade do adquirente e retenção/pagamentos anteriores antes de totalizar a entrada.'
              : item.cfop === '6911' ? 'Amostra grátis exige confirmar a destinação e regra própria antes de totalizar.'
                : paranaStMvaCandidates(nfe.issuedAt?.slice(0,10),item.ncm).some(row => row.article === 12) && answers.stMvaFallbackConfirmed !== true
                  ? 'Confirme a base por MVA do art. 97, § 1º, incluindo ausência de preço prevalente e hipóteses especiais.'
                  : original && regime === '3' && scope.supplier.state !== 'PR' && ownRate !== undefined && adjustmentRate !== undefined && compareDecimals(adjustmentRate,ownRate) > 0
                    ? 'Revise o ajuste interestadual da MVA original antes de totalizar a entrada.' : undefined
          if (entryReason) return { cfop: item.cfop, itemNumber: item.itemNumber, declaredIcms: item.declaredIcms?.amount,
            declaredIcmsSt: item.declaredIcms?.stAmount, declaredFcpSt: item.declaredIcms?.fcpStAmount,
            memory: { ...memory, status: 'PENDING_RULE' as const, reason: `${entryReason} O resultado anterior está preservado para auditoria.` } }
          if (specificStSector(item.ncm, item.cest, item.fuelAnpCode) && !memory.inputs.some(input => input.name === 'stSpecificMvaDecision')) return {
            cfop: item.cfop, itemNumber: item.itemNumber, declaredIcms: item.declaredIcms?.amount, declaredIcmsSt: item.declaredIcms?.stAmount,
            declaredFcpSt: item.declaredIcms?.fcpStAmount, declaredFcpStBase: item.declaredIcms?.fcpStBaseAmount, declaredFcpStRate: item.declaredIcms?.fcpStRate,
            memory: { ...memory, status: 'PENDING_RULE' as const, reason: 'A MVA de combustível ou veículo exige nova conferência das condições específicas. O resultado anterior está preservado para auditoria.' } }
          if (answers.fcpStApplicableConfirmed === undefined && !isAutomaticCalculation(memory)) return { cfop: item.cfop, itemNumber: item.itemNumber,
            declaredIcms: item.declaredIcms?.amount, declaredIcmsSt: item.declaredIcms?.stAmount, declaredFcpSt: item.declaredIcms?.fcpStAmount,
            declaredFcpStBase: item.declaredIcms?.fcpStBaseAmount, declaredFcpStRate: item.declaredIcms?.fcpStRate,
            memory: { ...memory, status: 'PENDING_DATA' as const, reason: 'Confirme a incidência de FCP-ST e revise a alíquota interna antes de totalizar. O resultado anterior está preservado para auditoria.' } }
        }
        return { cfop: item.cfop, itemNumber: item.itemNumber, declaredIcms: item.declaredIcms?.amount,
          declaredIcmsSt: item.declaredIcms?.stAmount, declaredFcpSt: item.declaredIcms?.fcpStAmount,
            declaredFcpStBase: item.declaredIcms?.fcpStBaseAmount, declaredFcpStRate: item.declaredIcms?.fcpStRate, memory }
      }),
    }
  })
}
