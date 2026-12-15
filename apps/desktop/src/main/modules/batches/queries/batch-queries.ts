import { getBatchConsolidation } from './batch-consolidation'
import { documentaryTaxReview, fiscalCalculationView, itemCalculationStatus, type BatchDetail, type BatchListItem } from '@motor/contracts'
import { SqliteBatchRepository, SqliteCompanyRepository, SqliteFiscalCatalogRepository,
  SqliteOrganizationRepository, SqliteCalculationRepository, type SqliteDatabase } from '@motor/database'
import { AppError, AppErrorCode } from '@motor/domain'
import { classifyFiscalItem } from '../../fiscal/adapters/sqlite/fiscal-item-classification'
import { conflictEvidence, effectiveProcessingDocument } from '../../fiscal/adapters/sqlite/conflict-evidence'
import { documentFiscalBlock, artifactSummary, documentaryState, readDocumentaryIndex, relatedEvents, type DocumentaryIndex } from '../../fiscal/adapters/sqlite/documentary-evidence'
import { paranaInterstateEntryExclusionReason, isCalculationEligibleCfop, calculationCfopExclusionReason } from '@motor/domain'
import { entryReviewFindings } from '../../fiscal/domain/entry-review-findings'
import { holdUnconfirmedPurchaseResult, isAutomaticCalculation } from '../../fiscal/domain/automatic-xml-calculation'
import { entryAutomationReview } from '../../fiscal/domain/entry-automation-review'
import { buildItemFiscalContext } from '../../fiscal/domain/item-fiscal-context'
import { readItemFiscalAnswers } from '../../fiscal/domain/item-fiscal-answers'
import { canReviewPurchaseItem, OTHER_PURCHASE_REASON, readDocumentPurchaseDecision } from '../../fiscal/domain/purchase-destination-policy'

export function queryBatches(connection: SqliteDatabase): readonly BatchListItem[] {
  const organization = new SqliteOrganizationRepository(connection).findSingle()
  if (!organization) return []
  const companies = new Map(
    new SqliteCompanyRepository(connection)
      .listByOrganization(organization.id)
      .map((company) => [company.id, company]),
  )
  const batches = new SqliteBatchRepository(connection)
  return batches.listByOrganization(organization.id).map((batch) => {
    const companyCount = batches.countCompaniesByBatch(batch.id)
    return {
      id: batch.id,
      status: batch.status,
      ...(batch.companyId ? { companyId: batch.companyId } : {}),
      ...(companyCount > 1
        ? { companyName: `${companyCount} empresas` }
        : (batch.companyId && companies.get(batch.companyId)
          ? { companyName: companies.get(batch.companyId)!.legalName }
          : {})),
      ...(batch.originalName ? { originalName: batch.originalName } : {}),
      receivedAt: batch.receivedAt,
      ...(batch.environmentCode ? { environmentCode: batch.environmentCode } : {}),
      totalFiles: batch.totalFiles,
      totalDocuments: batch.totalDocuments,
      totalPendencies: batch.totalPendencies,
    }
  })
}

/** Consulta compartilhada pela tela e pela exportação, com escopo da organização ativa. */
export function queryBatchDetail(connection: SqliteDatabase, batchId: string, runId?: string, evidence = readDocumentaryIndex(connection)): BatchDetail {
  const organization = new SqliteOrganizationRepository(connection).findSingle()
  const batches = new SqliteBatchRepository(connection)
  const batch = batches.findById(batchId)
  if (!organization || !batch || batch.organizationId !== organization.id) {
    throw new AppError(AppErrorCode.BATCH_NOT_FOUND)
  }
  const companies = new Map(new SqliteCompanyRepository(connection)
    .listByOrganization(organization.id).map((company) => [company.id, company]))
  // Regras fiscais vêm do registro histórico; a classificação cadastral usa o catálogo atual.
  const documents = batches.listNormalizedDocuments(batchId)
  const occurrences = batches.listOccurrences(batchId)
  const documentArtifacts = batches.listDocumentArtifacts(batchId)
  const relatedArtifacts = new Map(documentArtifacts.map(a => [a.id, a]))
  for (const document of documents) for (const event of relatedEvents(evidence, document)) relatedArtifacts.set(event.id, event)
  const fiscalBlocks = new Map(documents.map(document => [document.id, documentFiscalBlock(effectiveProcessingDocument(evidence, document), documentArtifacts)] as const))
  const calculations = new SqliteCalculationRepository(connection)
  const latestCalculations = calculations.latestByDocuments(documents.map(document => document.id))
  const ruleAssessmentRuns = batches.listRuleAssessmentRuns(batchId)
  const selectedAssessments = runId ? batches.readRuleAssessmentsForRun(batchId, runId) : undefined
  const originalAssessment = documents.flatMap((document) => Object.values(document.ruleAssessments ?? {}))[0]
  const catalog = new SqliteFiscalCatalogRepository(connection)
  const assignedCompanyIds = [...new Set(documents.map((document) => document.companyId).filter((id): id is string => Boolean(id)))]
  const profilesByCompany = new Map(assignedCompanyIds.map((id) => [id, catalog.listProfiles(id)] as const))
  const productsByCompany = new Map(assignedCompanyIds.map((id) => [id, catalog.listSupplierProducts(id)] as const))
  const companyIds = new Set(documents.map((document) => document.companyId).filter(Boolean))
  const companyName = companyIds.size > 1
    ? `${companyIds.size} empresas`
    : (batch.companyId ? companies.get(batch.companyId)?.legalName : undefined)
  return {
    batch: {
      id: batch.id,
      status: batch.status,
      ...(batch.companyId ? { companyId: batch.companyId } : {}),
      ...(companyName ? { companyName } : {}),
      ...(companyIds.size === 1 && companies.get([...companyIds][0]!) ? { companyCnpj: companies.get([...companyIds][0]!)!.cnpj } : {}),
      ...(batch.originalName ? { originalName: batch.originalName } : {}),
      receivedAt: batch.receivedAt,
      ...(batch.environmentCode ? { environmentCode: batch.environmentCode } : {}),
      totalFiles: batch.totalFiles,
      totalDocuments: batch.totalDocuments,
      totalPendencies: batch.totalPendencies,
    },
    consolidation: getBatchConsolidation(connection, batchId, evidence),
    occurrences: occurrences.map((occurrence) => ({
      id: occurrence.id,
      originalName: occurrence.originalName,
      relativePath: occurrence.relativePath,
      kind: occurrence.detectedKind,
      origin: occurrence.origin,
      contentHash: occurrence.contentHash,
      sizeBytes: occurrence.sizeBytes,
      ...(occurrence.accessKey ? { accessKey: occurrence.accessKey } : {}),
      ingestionStatus: occurrence.ingestionStatus,
      repetition: occurrence.repetition,
      contentConflict: occurrence.contentConflict,
      eligibleForTotals: occurrence.eligibleForTotalsByOccurrencePolicy,
    })),
    diagnostics: batches.listDiagnostics(batchId).map((diagnostic) => ({
      id: diagnostic.id,
      source: diagnostic.source,
      code: diagnostic.code,
      message: diagnostic.message,
    })),
    artifacts: [...relatedArtifacts.values()].map(artifact => artifactSummary(evidence, artifact,
      documents.find(d => d.normalized.accessKey === artifact.normalized.accessKey && d.normalized.environmentCode === artifact.normalized.environmentCode))),
    ruleAssessmentRuns,
    ...(originalAssessment ? { originalAssessmentPack: { id: originalAssessment.packId, version: originalAssessment.packVersion } } : {}),
    documents: documents.map(document => {
      const { id, companyId, normalized, ruleAssessments } = document
      const run = latestCalculations.get(id)
      const decision = readDocumentPurchaseDecision(run?.items[0]?.memory)
      const companyCnpj = companies.get(companyId ?? '')?.cnpj
      const state = documentaryState(evidence, document)
      const editable = !fiscalBlocks.get(id) && !state.reason && normalized.items.some(item => canReviewPurchaseItem(normalized, item, companyCnpj))
      const memories = new Map(run?.items.map(entry => [entry.itemNumber, entry.memory]))
      const needsPurchaseReview = !decision && editable && normalized.items.some(item => {
        if (!canReviewPurchaseItem(normalized, item, companyCnpj)) return false
        const memory = memories.get(item.itemNumber)
        if (memory && normalized.finalConsumerIndicator !== '0' && isAutomaticCalculation(memory)) return true
        return !memory || (!documentaryTaxReview(memory) && itemCalculationStatus(memory) !== 'CALCULATED')
      })
      return {
        id,
        documentaryStatus: state.status,
        ...(state.reason ? { documentaryReason: state.reason } : {}),
        ...(decision || needsPurchaseReview ? { purchaseReview: {
          editable, ...(decision ? { decision } : {}), ...(run ? { runId: run.id } : {}),
          ...(normalized.finalConsumerIndicator !== undefined ? { xmlFinalConsumerIndicator: normalized.finalConsumerIndicator } : {}),
        } } : {}),
        ...(companyId ? { companyId } : {}),
        ...(companyId && companies.get(companyId) ? { companyName: companies.get(companyId)!.legalName } : {}),
        ...(companyId && companies.get(companyId) ? { companyCnpj: companies.get(companyId)!.cnpj } : {}),
        accessKey: normalized.accessKey,
        model: normalized.model,
        number: normalized.number,
        series: normalized.series,
        ...(normalized.issuedAt ? { issuedAt: normalized.issuedAt } : {}),
        ...(normalized.environmentCode ? { environmentCode: normalized.environmentCode } : {}),
        ...(() => { const document = effectiveProcessingDocument(evidence, evidence.documents.get(id)!)
          const resolution = conflictEvidence(evidence, document)
          return { eligibleForProcessing: document.eligibleForProcessing, ...(document.pendingReason ? { pendingReason: document.pendingReason } : {}),
            ...(resolution ? { conflictResolution: resolution } : {}) } })(),
        ...(normalized.issuer.name ? { issuerName: normalized.issuer.name } : {}),
        ...(normalized.issuer.taxId ? { issuerTaxId: normalized.issuer.taxId } : {}),
        ...(normalized.recipient?.name ? { recipientName: normalized.recipient.name } : {}),
        ...(normalized.recipient?.taxId ? { recipientTaxId: normalized.recipient.taxId } : {}),
        items: normalized.items.map((item) => {
          const rawSaved = memories.get(item.itemNumber)
          const selectedAssessment = selectedAssessments?.get(id)?.[item.itemNumber] ?? ruleAssessments?.[item.itemNumber]
          const entryExclusion = decision === 'OTHER' ? OTHER_PURCHASE_REASON
            : paranaInterstateEntryExclusionReason(normalized, item.cfop, companyCnpj)
              ?? (decision === 'RESALE' && !canReviewPurchaseItem(normalized, item, companyCnpj) ? 'Item fora do total da NF-e.' : undefined)
          const automationReview = !decision && !fiscalBlocks.get(id) ? entryAutomationReview(normalized, item, companyCnpj) : undefined
          const onHold = !decision && rawSaved ? holdUnconfirmedPurchaseResult(normalized, item, companyCnpj, rawSaved) : undefined
          const classification = classifyFiscalItem(
            companyId, normalized.issuer.taxIdType === 'CNPJ' ? normalized.issuer.taxId : undefined,
            item.supplierProductCode, normalized.issuedAt, profilesByCompany.get(companyId ?? '') ?? [],
            productsByCompany.get(companyId ?? '') ?? [],
          )
          const automaticProfile = classification.classification !== 'CLASSIFICADO' && rawSaved
            && !onHold && !entryExclusion && !fiscalBlocks.get(id) && !state.reason
            && canReviewPurchaseItem(normalized, item, companyCnpj) && isAutomaticCalculation(rawSaved)
            && itemCalculationStatus(rawSaved) === 'CALCULATED'
          return {
            itemNumber: item.itemNumber,
            ...(automationReview ? { entryAutomationReview: automationReview } : {}),
            entryCalculationEligible: !entryExclusion,
            ...(entryExclusion ? { entryCalculationExclusionReason: entryExclusion } : {}),
            ...(decision !== 'OTHER' && normalized.operationDirection === '1' && normalized.recipient?.state === 'PR' && normalized.issuer.state !== 'PR'
              && companyCnpj === normalized.recipient?.taxId
              ? { entryReviewReasons: entryReviewFindings(normalized, item, decision === 'RESALE' ? { destination: 'RESALE', destinationBasis: 'CONFIRMED' }
                : readItemFiscalAnswers(memories.get(item.itemNumber))).findings.map(f => f.reason) } : {}),
            calculation: (() => {
              if (onHold) return onHold
              const saved = rawSaved ? { memory: { ...fiscalCalculationView(rawSaved), schemaVersion: 1 as const } } : undefined
              if (decision && saved && run) return { ...saved.memory, runId: run.id, engineVersion: run.engineVersion }
              const calculation = buildItemFiscalContext(normalized, item, readItemFiscalAnswers(saved?.memory), saved?.memory, run?.id,
                fiscalBlocks.get(id), companyCnpj).calculation
              // A situação documental controla os totais; a memória salva permanece visível para diagnóstico.
              return saved && run ? { ...saved.memory, runId: run.id, engineVersion: run.engineVersion,
                ...(!isAutomaticCalculation(saved.memory) && saved.memory.status !== 'CALCULATED' && calculation.status === saved.memory.status && calculation.reason
                  ? { reason: calculation.reason } : {}),
                ...(saved.memory.status === 'CALCULATED' && readItemFiscalAnswers(saved.memory).entryMethod
                  && (calculation.status !== 'CALCULATED' || calculation.reviewReason)
                  ? { reviewReason: calculation.reviewReason ?? `${calculation.reason ?? 'Revise as condições da entrada.'} O resultado anterior está preservado para auditoria.`,
                      reviewStatus: calculation.reviewStatus ?? (calculation.status === 'CALCULATED' ? 'PENDING_RULE' as const : calculation.status) } : {}),
                ...(!isCalculationEligibleCfop(item.cfop) ? { reviewStatus: 'UNSUPPORTED' as const, reviewReason: `${calculationCfopExclusionReason} O resultado anterior está preservado para auditoria.` } : {}),
                ...(isCalculationEligibleCfop(item.cfop) && saved.memory.status === 'CALCULATED' && !isAutomaticCalculation(saved.memory) && (saved.memory.component ?? saved.memory.result?.component) === 'ICMS_ST' && (readItemFiscalAnswers(saved.memory).fcpStApplicableConfirmed === undefined || (calculation.inputs.some(input => input.name === 'stSpecificMvaDecision') && !saved.memory.inputs.some(input => input.name === 'stSpecificMvaDecision')))
                  ? { reviewReason: `${calculation.reason ?? 'Confirme a incidência de FCP-ST e revise a alíquota interna.'} O cálculo anterior está preservado para auditoria.`,
                      reviewStatus: calculation.status === 'CALCULATED' ? 'PENDING_DATA' as const : calculation.status } : {}) } : calculation
            })(),
            ...(selectedAssessment ? { ruleAssessment: selectedAssessment } : {}),
            ...(runId && ruleAssessments?.[item.itemNumber]
              ? { originalRuleAssessment: ruleAssessments[item.itemNumber] } : {}),
            ...(automaticProfile ? {
              classification: 'CLASSIFICADO' as const, classificationReason: 'AUTOMATIC_PROFILE' as const,
              fiscalProfileName: 'Perfil fiscal automático',
            } : classification),
            ...(item.supplierProductCode ? { supplierProductCode: item.supplierProductCode } : {}),
            ...(item.description ? { description: item.description } : {}),
            ...(item.ncm ? { ncm: item.ncm } : {}),
            ...(item.cfop ? { cfop: item.cfop } : {}),
            ...(item.productAmount ? { productAmount: item.productAmount } : {}),
            ...(item.declaredIcms?.amount ? { declaredIcmsAmount: item.declaredIcms.amount } : {}),
            ...(item.declaredIcms?.stAmount !== undefined ? { declaredIcmsStAmount: item.declaredIcms.stAmount } : {}),
            ...(item.declaredIcms?.fcpStAmount !== undefined ? { declaredFcpStAmount: item.declaredIcms.fcpStAmount } : {}),
            ...(item.declaredIcms?.fcpStBaseAmount !== undefined ? { declaredFcpStBaseAmount: item.declaredIcms.fcpStBaseAmount } : {}),
            ...(item.declaredIcms?.fcpStRate !== undefined ? { declaredFcpStRate: item.declaredIcms.fcpStRate } : {}),
          }
        }),
      }
    }),
  }
}
