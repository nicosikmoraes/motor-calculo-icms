export const IPC_CHANNELS = {
  LIST_DOCUMENT_CONFLICTS: 'documents:list-conflicts',
  SAVE_CONFLICT_RESOLUTION: 'documents:save-conflict',
  LIST_DOCUMENT_REVIEWS: 'documents:list-reviews',
  SAVE_DOCUMENT_REVIEW: 'documents:save-review',
  GET_MONTHLY_CONFERENCE: 'report:monthly-conference',
  EXPORT_MONTHLY_EXCEL: 'report:export-monthly-excel',
  EXPORT_BATCH_EXCEL: 'report:export-batch-excel',
  SET_BACKUP_RETENTION: 'backup:set-retention',
  RESTORE_BACKUP: 'backup:restore',
  GET_BACKUP_STATUS: 'backup:status',
  CREATE_BACKUP: 'backup:create',
  APP_VERSION: 'app:get-version',
  OPEN_DONATION_CHECKOUT: 'donations:open-checkout',
  GET_CURRENT_DONATION: 'donations:get-current',
  CREATE_DONATION: 'donations:create',
  RETRY_DONATION: 'donations:retry',
  LIST_DONATION_OPTIONS: 'donations:list-options',
  START_CARD_DONATION: 'donations:start-card',
  GET_CARD_DONATION: 'donations:get-card',
  OPEN_CARD_CHECKOUT: 'donations:open-card-checkout',
  AUTH_REGISTER: 'auth:register',
  AUTH_SIGN_IN: 'auth:sign-in',
  AUTH_SIGN_OUT: 'auth:sign-out',
  AUTH_GET_SESSION: 'auth:get-session',
  AUTH_SESSION_EXPIRED: 'auth:session-expired',
  ADMIN_LIST_DONATIONS: 'admin:list-donations',
  EXPORT_PACK: 'interchange:export',
  PREVIEW_PACK: 'interchange:preview',
  IMPORT_PACK: 'interchange:import',
  DISCARD_PACK: 'interchange:discard',
  GET_WORKSPACE: 'workspace:get',
  LIST_REGISTRATION_AUDIT: 'registrations:audit-list',
  CREATE_ORGANIZATION: 'workspace:create-organization',
  RENAME_ORGANIZATION: 'workspace:rename-organization',
  CREATE_COMPANY: 'companies:create',
  UPDATE_COMPANY: 'companies:update',
  INACTIVATE_COMPANY: 'companies:inactivate',
  REACTIVATE_COMPANY: 'companies:reactivate',
  LIST_FISCAL_PROFILES: 'fiscal-profiles:list',
  LIST_FISCAL_PROFILE_SUGGESTIONS: 'fiscal-profiles:list-suggestions',
  CREATE_SUGGESTED_FISCAL_PROFILE: 'fiscal-profiles:create-suggestion',
  GET_BUILTIN_RULE_PACK: 'fiscal-rules:built-in-pack',
  LIST_VERSIONED_RULES: 'fiscal-rules:list-versioned',
  CREATE_RULE_DRAFT: 'fiscal-rules:create-draft',
  UPDATE_RULE_DRAFT: 'fiscal-rules:update-draft',
  CREATE_RULE_VERSION: 'fiscal-rules:new-version',
  APPROVE_RULE: 'fiscal-rules:approve',
  REVOKE_RULE: 'fiscal-rules:revoke',
  LIST_RULE_AUDIT: 'fiscal-rules:list-audit',
  CREATE_FISCAL_PROFILE: 'fiscal-profiles:create',
  UPDATE_FISCAL_PROFILE: 'fiscal-profiles:update',
  INACTIVATE_FISCAL_PROFILE: 'fiscal-profiles:inactivate',
  REACTIVATE_FISCAL_PROFILE: 'fiscal-profiles:reactivate',
  LIST_SUPPLIER_PRODUCTS: 'supplier-products:list',
  SAVE_SUPPLIER_PRODUCT: 'supplier-products:save',
  UPDATE_SUPPLIER_PRODUCT: 'supplier-products:update',
  INACTIVATE_SUPPLIER_PRODUCT: 'supplier-products:inactivate',
  REACTIVATE_SUPPLIER_PRODUCT: 'supplier-products:reactivate',
  SELECT_SOURCES: 'batch:select-sources',
  INSPECT_SOURCES: 'batch:inspect-sources',
  PAUSE_BATCH_OPERATION: 'batch:pause-operation',
  LIST_RECOVERABLE_IMPORTS: 'batch:list-recoverable-imports',
  RESUME_IMPORT: 'batch:resume-import',
  CREATE_BATCH: 'batch:create',
  CANCEL_BATCH_OPERATION: 'batch:cancel-operation',
  BATCH_PROGRESS: 'batch:progress',
  LIST_BATCHES: 'batch:list',
  GET_DASHBOARD: 'dashboard:get',
  GET_BATCH_DETAIL: 'batch:get-detail',
  REASSESS_BATCH_RULES: 'batch:reassess-rules',
  GET_ITEM_FISCAL_CONTEXT: 'batch:get-item-fiscal-context',
  SAVE_ITEM_FISCAL_ANSWERS: 'batch:save-item-fiscal-answers',
  SAVE_DOCUMENT_PURCHASE_DECISION: 'batch:save-document-purchase-decision',
  APPLY_REUSABLE_FISCAL_ANSWERS: 'batch:apply-reusable-fiscal-answers',
} as const

export interface OrganizationSummary {
  id: string
  revision: number
  name: string
}

export interface CompanySummary {
  id: string
  revision: number
  legalName: string
  tradeName?: string
  cnpj: string
  state: string
  active: boolean
}

export enum RegistrationEntityCode {
  ORGANIZATION = 'ORGANIZATION', COMPANY = 'COMPANY',
  FISCAL_PROFILE = 'FISCAL_PROFILE', SUPPLIER_PRODUCT = 'SUPPLIER_PRODUCT',
}
export enum RegistrationOperationCode {
  CREATE = 'CREATE', UPDATE = 'UPDATE',
  INACTIVATE = 'INACTIVATE', REACTIVATE = 'REACTIVATE',
}
export interface RegistrationAuditEvent {
  id: string
  entity: RegistrationEntityCode
  entityId: string
  operation: RegistrationOperationCode
  revision: number
  changes: Readonly<Record<string, { before: string | number | boolean | null; after: string | number | boolean | null }>>
  computer: string
  systemUser: string
  createdAt: string
}
export interface RegistrationAuditFilter {
  entity?: RegistrationEntityCode
  entityId?: string
  operation?: RegistrationOperationCode
  from?: string
  until?: string
  limit?: number
}

export interface WorkspaceState {
  organization?: OrganizationSummary
  companies: readonly CompanySummary[]
}

export interface DonationAttemptSummary {
  paymentId: string
  status: string
  reason?: string | null
  checkoutSessionId?: string | null
  checkoutUrl?: string | null
}

export interface DonationOrderSummary {
  orderId: string
  amount: string
  currency: 'BRL'
  status: string
  reason?: string | null
  paymentId?: string
  checkoutUrl?: string | null
  attempts?: readonly DonationAttemptSummary[]
  events?: readonly { status?: string | null; reason?: string | null; occurredAt?: string }[]
}

/** Opção de apoio cadastrada na API (US13). A tela escolhe a opção; o valor nunca sai dela. */
export interface DonationOption {
  id: string
  amount: string
  currency: 'BRL'
}

/** Campos que o Card Payment Brick devolve e que a API usa para cobrar. Sem valor: quem decide é o servidor. */
export interface CardCheckoutSubmission {
  token: string
  payment_method_id: string
  issuer_id?: string
  identification: { type: 'CPF'; number: string }
}

/** O que a janela isolada do checkout recebe para montar o formulário. */
export interface CardCheckoutContext {
  publicKey: string
  email: string
  /** Só para exibir no formulário; a cobrança usa o valor gravado no pedido. */
  amount: string
}

export type CardCheckoutState = 'pago' | 'em_analise' | 'recusado' | 'verificando'

export interface CardCheckoutResult {
  state: CardCheckoutState
  message: string
  /** true quando não cabe outro envio nesta janela (pago ou em análise). */
  done: boolean
}

/** Canais exclusivos da janela de checkout: só respondem à própria janela, nunca à janela principal. */
export const CHECKOUT_CHANNELS = {
  CONTEXT: 'checkout:context',
  SUBMIT: 'checkout:submit',
} as const

export interface CheckoutApi {
  context(): Promise<CardCheckoutContext>
  submit(card: CardCheckoutSubmission): Promise<CardCheckoutResult>
  close(): void
}

export interface CreateDonationInput {
  intent: string
  operation: string
  amount: string
  currency: 'BRL'
}

export interface DonationInputError {
  kind: 'invalid_input'
  field: 'amount' | 'currency'
  message: string
}

/** Contrato de edição versionada, usado quando a migration de revisões estiver ativa. */
export interface RegistrationMutationInput {
  id: string
  expectedRevision: number
}

export interface RegistrationMutationResult {
  id: string
  revision: number
}

export interface UpdateOrganizationRegistrationInput extends RegistrationMutationInput {
  name: string
}

export interface UpdateCompanyRegistrationInput extends RegistrationMutationInput {
  legalName: string
  tradeName?: string
  state: string
}

export interface UpdateFiscalProfileRegistrationInput extends RegistrationMutationInput {
  name: string
  validFrom: string
  validUntil?: string
}

export interface UpdateSupplierProductRegistrationInput extends RegistrationMutationInput {
  profileId: string
}

export interface CreateOrganizationInput {
  name: string
}

export interface RenameOrganizationInput {
  name: string
  expectedRevision: number
}

export interface CreateCompanyInput {
  legalName: string
  tradeName?: string
  cnpj: string
  state: string
}

/** Proposta cadastral extraída de XMLs; não representa regra ou alíquota aprovada. */
export interface FiscalProfileSuggestion {
  key: string
  name: string
  validFrom: string
  ncm: string
  cest?: string
  originCode?: string
  documentCount: number
  products: readonly { supplierCnpj: string; productCode: string; description?: string }[]
}

export interface CreateSuggestedFiscalProfileInput {
  companyId: string
  suggestionKey: string
}

export interface CreateSuggestedFiscalProfileResult {
  profile: FiscalProfileSummary
  linkedProducts: number
}

export interface FiscalProfileSummary {
  active: boolean
  id: string
  revision: number
  companyId: string
  name: string
  validFrom: string
  validUntil?: string
}

export interface CreateFiscalProfileInput {
  companyId: string
  name: string
  validFrom: string
  validUntil?: string
}

export interface SupplierProductSummary {
  active: boolean
  id: string
  revision: number
  companyId: string
  supplierCnpj: string
  productCode: string
  profileId: string
}

export interface SaveSupplierProductInput {
  expectedRevision?: number
  companyId: string
  supplierCnpj: string
  productCode: string
  profileId: string
}

export enum SourceKindCode {
  XML = 'XML',
  ZIP = 'ZIP',
}
export type SourceKind = `${SourceKindCode}`
export interface SelectedSource {
  path: string
  kind: SourceKind
}

export interface BatchCompanyCandidate {
  cnpj: string
  legalName?: string
  state?: string
  roles: readonly ('ISSUER' | 'RECIPIENT')[]
  documentCount: number
  matchedCompanyId?: string
}

export interface BatchSourceIssue {
  source: string
  code: string
  message: string
}

export interface BatchPreparation {
  documents: readonly BatchPreparedDocument[]
  artifacts: readonly { source: string; kind: 'PROTOCOL' | 'EVENT'; accessKey: string; eventType?: string }[]
  candidates: readonly BatchCompanyCandidate[]
  issues: readonly BatchSourceIssue[]
  inspectedXmlCount: number
  totalEntries: number
  environmentCodes: readonly ('1' | '2')[]
}

export interface BatchPreparedDocument {
  suggestedCompanyCnpj?: string
  source: string
  accessKey: string
  number: string
  issuerCnpj?: string
  recipientCnpj?: string
}

export interface CreateBatchInput {
  operationId: string
  artifactCompanyId?: string
  totalEntries: number
  assignments: readonly { source: string; companyId: string }[]
  environmentCode: '1' | '2'
  sources: readonly SelectedSource[]
}

export enum BatchOperationPhaseCode {
  INSPECTING = 'INSPECTING',
  PROCESSING = 'PROCESSING',
  SAVING = 'SAVING',
  CANCELLING = 'CANCELLING',
}

export interface BatchOperationProgress {
  operationId: string
  phase: `${BatchOperationPhaseCode}`
  completed: number
  total: number
  currentSource?: string
}

export interface RecoverableImport {
  id: string
  originalName: string
  receivedAt: string
  stagedEntries: number
  totalEntries: number
  error?: string
}

export interface CreatedBatchSummary {
  id: string
  status: string
  totalFiles: number
  totalDocuments: number
  totalPendencies: number
}

export interface BatchListItem extends CreatedBatchSummary {
  companyCnpj?: string
  companyId?: string
  companyName?: string
  originalName?: string
  receivedAt: string
  environmentCode?: '1' | '2'
}

/** Contagens de documentos; pendências e divergências são contadas por item. */
export interface DashboardCounts {
  receivedNotes: number
  calculatedNotes: number
  pendingNotes: number
  excludedNotes: number
  blockedNotes: number
  reviewNotes: number
  pendingItems: number
  divergentItems: number
}
export interface DashboardCompanyCounts extends DashboardCounts { companyId?: string }
export interface DashboardBatchSummary extends BatchListItem {
  counts: DashboardCounts
  companies: readonly DashboardCompanyCounts[]
}

export interface BatchOccurrenceSummary {
  id: string
  originalName: string
  relativePath: string
  kind: string
  origin: string
  contentHash: string
  sizeBytes: number
  accessKey?: string
  ingestionStatus: string
  repetition: string
  contentConflict: string
  eligibleForTotals: boolean
}

export interface BatchDiagnosticSummary {
  id: string
  source: string
  code: string
  message: string
}

export enum ItemClassificationReasonCode {
  COMPANY_MISSING = 'COMPANY_MISSING',
  ISSUER_CNPJ_MISSING = 'ISSUER_CNPJ_MISSING',
  PRODUCT_CODE_MISSING = 'PRODUCT_CODE_MISSING',
  PRODUCT_NOT_LINKED = 'PRODUCT_NOT_LINKED',
  PRODUCT_INACTIVE = 'PRODUCT_INACTIVE',
  PROFILE_NOT_FOUND = 'PROFILE_NOT_FOUND',
  PROFILE_INACTIVE = 'PROFILE_INACTIVE',
  ISSUE_DATE_MISSING = 'ISSUE_DATE_MISSING',
  PROFILE_NOT_YET_VALID = 'PROFILE_NOT_YET_VALID',
  PROFILE_EXPIRED = 'PROFILE_EXPIRED',
  PROFILE_ACTIVE = 'PROFILE_ACTIVE',
  AUTOMATIC_PROFILE = 'AUTOMATIC_PROFILE',
}
export type ItemClassificationReason = `${ItemClassificationReasonCode}`
export enum FiscalRuleStatusCode {
  DRAFT = 'DRAFT',
  APPROVED = 'APPROVED',
  REVOKED = 'REVOKED',
}

export interface RuleDraftFields {
  name: string
  level: string
  priority: number
  priorityReason?: string
  validFrom: string
  validUntil?: string
  legalBasis?: string
  conditions: Readonly<Record<string, string>>
}
export interface CreateRuleDraftInput extends RuleDraftFields {}
export interface UpdateRuleDraftInput extends RuleDraftFields {
  id: string
  expectedRevision: number
}
export interface RuleVersionMutationInput {
  id: string
  expectedRevision: number
}
export interface RevokeRuleInput extends RuleVersionMutationInput {
  reason: string
}
export interface VersionedRuleSummary extends RuleDraftFields {
  id: string
  familyId: string
  version: number
  revision: number
  status: `${FiscalRuleStatusCode}`
  createdAt: string
  updatedAt: string
  approvedAt?: string
  revokedAt?: string
  revocationReason?: string
}
export interface RuleAuditSummary {
  id: string
  versionId: string
  operation: 'CREATE_DRAFT' | 'UPDATE_DRAFT' | 'NEW_VERSION' | 'APPROVE' | 'REVOKE'
  revision: number
  changes: Readonly<Record<string, { before: string | number | null; after: string | number | null }>>
  computer: string
  systemUser: string
  createdAt: string
}

export enum RuleAssessmentKindCode {
  SELECTED = 'SELECTED',
  AMBIGUOUS = 'AMBIGUOUS',
  DRAFT_MATCH = 'DRAFT_MATCH',
  NO_MATCH = 'NO_MATCH',
}

/** Motivos persistidos com a avaliação; podem coexistir no mesmo item. */
export enum RuleAssessmentPendingCode {
  REGRA_NAO_ENCONTRADA = 'REGRA_NAO_ENCONTRADA',
  REGRA_AMBIGUA = 'REGRA_AMBIGUA',
  PRODUTO_NAO_CLASSIFICADO = 'PRODUTO_NAO_CLASSIFICADO',
  DIVERGENCIA_CADASTRAL = 'DIVERGENCIA_CADASTRAL',
}

export enum FiscalItemClassificationCode {
  CLASSIFICADO = 'CLASSIFICADO',
  PENDENTE = 'PENDENTE',
  FORA_DA_VIGENCIA = 'FORA_DA_VIGENCIA',
}

export interface BuiltinRuleSummary {
  id: string
  version: number
  name: string
  status: `${FiscalRuleStatusCode}`
  validFrom: string
  validUntil?: string
  legalBasis: string
  sourceUrl: string
  proposedRate: string
  reviewNote: string
  reviewStage: 'CONDITIONS_AND_RATE_APPROVED'
  reviewedOn: string
  conditions: Readonly<Record<string, string>>
}

export interface BuiltinRulePackSummary {
  id: string
  version: number
  rules: readonly BuiltinRuleSummary[]
}

export interface RuleEvaluationSummary {
  ruleId: string
  ruleName: string
  status: BuiltinRuleSummary['status']
  proposedRate?: string
  reviewStage?: BuiltinRuleSummary['reviewStage']
  source?: 'BUILTIN' | 'LOCAL'
  familyId?: string
  version?: number
  level?: string
  priority?: number
  legalBasis?: string
  conditions?: Readonly<Record<string, string>>
  selectionRank?: number
  exclusionReasons: readonly string[]
  mismatchedConditions: readonly string[]
}

export interface ItemRuleAssessment {
  packId: string
  packVersion: number
  assessedAt: string
  context: Readonly<Record<string, string>>
  kind: `${RuleAssessmentKindCode}`
  selectedRuleId?: string
  selectedRuleVersion?: number
  tiedRuleIds?: readonly string[]
  pendingCodes?: readonly `${RuleAssessmentPendingCode}`[]
  pendingDetail?: ItemClassificationReason
  evaluated: readonly RuleEvaluationSummary[]
}

export interface FiscalItemSummary {
  entryAutomationReview?: EntryAutomationReview
  entryCalculationEligible?: boolean
  entryCalculationExclusionReason?: string
  entryReviewReasons?: readonly string[]
  itemNumber: string
  classification: `${FiscalItemClassificationCode}`
  classificationReason: ItemClassificationReason
  ruleAssessment?: ItemRuleAssessment
  originalRuleAssessment?: ItemRuleAssessment
  profileValidFrom?: string
  profileValidUntil?: string
  fiscalProfileName?: string
  supplierProductCode?: string
  description?: string
  ncm?: string
  cfop?: string
  productAmount?: string
  declaredIcmsAmount?: string
  declaredIcmsStAmount?: string
  declaredFcpStAmount?: string
  declaredFcpStBaseAmount?: string
  declaredFcpStRate?: string
  calculation: ItemCalculationSummary
}

export enum CalculationStatusCode {
  PENDING_RULE = 'PENDING_RULE',
  PENDING_DATA = 'PENDING_DATA',
  UNSUPPORTED = 'UNSUPPORTED',
  CALCULATED = 'CALCULATED',
}

export enum CalculationInputTreatmentCode {
  INCLUDED = 'INCLUDED',
  EXCLUDED = 'EXCLUDED',
  UNDECIDED = 'UNDECIDED',
}

export type TaxComponent = 'ICMS' | 'ICMS_ST' | 'FCP_ST' | 'ICMS_ENTRY'
export interface ItemComponentCalculationSummary {
  component?: TaxComponent
  reviewReason?: string
  reviewStatus?: Exclude<`${CalculationStatusCode}`, 'CALCULATED'>
  deferredAmount?: string
  comparisons?: readonly {
    component: 'BASE' | 'RATE' | 'MVA' | 'ICMS' | 'ICMS_ST' | 'FCP_ST' | 'ICMS_ENTRY'; calculated: string; declared?: string; difference?: string; tolerance: string
    status: 'MATCH' | 'WITHIN_TOLERANCE' | 'DIFFERENT' | 'NOT_DECLARED' | 'INVALID_DECLARED'
  }[]
  status: `${CalculationStatusCode}`
  reason?: string
  runId?: string
  engineVersion?: string
  rule?: { id: string; version: number; legalBasis: string }
  inputs: readonly { name: string; value?: string; source: string; treatment: `${CalculationInputTreatmentCode}`; reason?: string }[]
  steps: readonly { name: string; operation: string; inputs: Readonly<Record<string, string>>; result: string; rounding?: { scale: number; mode: string } }[]
  result?: { component?: TaxComponent; base: string; rate: string; amount: string }
  declared?: { base?: string; rate?: string; amount?: string }
}
export interface ItemCalculationSummary extends ItemComponentCalculationSummary {
  additionalComponents?: readonly ItemComponentCalculationSummary[]
}
export interface DocumentaryTaxReview {
  kind: 'PREVIOUS_ST' | 'SIMPLE_WITHOUT_HIGHLIGHT' | 'EXEMPT_DECLARED'
  title: string
  reason: string
  reported: {
    retainedStBaseAmount?: string; retainedStRate?: string; retainedStAmount?: string; substituteIcmsAmount?: string
    retainedFcpStBaseAmount?: string; retainedFcpStRate?: string; retainedFcpStAmount?: string; exemptAmount?: string
  }
}
/** Tratamento documental não é uma apuração de imposto devido, inclusive em memórias antigas. */
export function documentaryTaxReview(calculation: Pick<ItemComponentCalculationSummary, 'inputs'>): DocumentaryTaxReview | undefined {
  if (!calculation.inputs.some(input => input.name === 'automaticXmlCalculation')) return undefined
  const kind = calculation.inputs.find(input => input.name === 'xmlTreatment')?.value
  if (!['PREVIOUS_ST', 'SIMPLE_WITHOUT_HIGHLIGHT', 'EXEMPT_DECLARED'].includes(kind ?? '')) return undefined
  const reported: DocumentaryTaxReview['reported'] = {}
  for (const field of ['retainedStBaseAmount', 'retainedStRate', 'retainedStAmount', 'substituteIcmsAmount', 'retainedFcpStBaseAmount', 'retainedFcpStRate', 'retainedFcpStAmount', 'exemptAmount'] as const) {
    const value = calculation.inputs.find(input => input.name === field)?.value
    if (value !== undefined) reported[field] = value
  }
  return { kind: kind as DocumentaryTaxReview['kind'], reported,
    title: kind === 'PREVIOUS_ST' ? 'ST anterior informada' : kind === 'SIMPLE_WITHOUT_HIGHLIGHT' ? 'Simples Nacional sem destaque' : 'Isenção informada no XML',
    reason: kind === 'PREVIOUS_ST' ? 'O XML informa retenção anterior. A base, a alíquota e o imposto dessa etapa não comprovam o débito atual. A apuração de complemento, restituição ou novo recolhimento exige a operação original e a regra aplicável.'
      : kind === 'SIMPLE_WITHOUT_HIGHLIGHT' ? 'O código do Simples do emitente não determina sozinho o imposto devido pelo destinatário. Sem destaque no XML não significa imposto devido igual a zero; a apuração exige o regime e a obrigação da empresa analisada.'
        : 'O XML informa isenção. A validade do benefício e as condições da operação precisam de uma regra fiscal aplicável; não foi apurado imposto devido igual a zero.' }
}
export function fiscalCalculationView<T extends ItemCalculationSummary>(calculation: T): T {
  const review = documentaryTaxReview(calculation)
  if (!review) return calculation
  const documented = { ...calculation }
  delete documented.result
  delete documented.comparisons
  delete documented.deferredAmount
  delete documented.additionalComponents
  delete documented.reviewReason
  delete documented.reviewStatus
  documented.status = 'PENDING_RULE'
  documented.reason = review.reason
  documented.steps = []
  return documented
}
export function itemCalculationComponents(calculation: ItemCalculationSummary): readonly ItemComponentCalculationSummary[] {
  const safe = fiscalCalculationView(calculation)
  return [safe, ...(safe.additionalComponents ?? [])]
}
/** Situação do item: cada componente conserva o resultado e a pendência próprios. */
export function itemCalculationStatus(calculation: ItemCalculationSummary): `${CalculationStatusCode}` {
  const components = itemCalculationComponents(calculation)
  const review = components.find(component => component.reviewReason)
  if (review) return review.reviewStatus ?? 'PENDING_RULE'
  if (components.some(component => component.status === 'UNSUPPORTED')) return 'UNSUPPORTED'
  if (components.some(component => component.status === 'PENDING_RULE')) return 'PENDING_RULE'
  if (components.some(component => component.status === 'PENDING_DATA')) return 'PENDING_DATA'
  return 'CALCULATED'
}

export interface ItemFiscalAnswers {
  purchaseDestinationUnknown?: boolean
  purchaseProductConfirmation?: 'MATCHES' | 'DIFFERENT' | 'UNKNOWN'
  purchasePaymentStatus?: 'HAS_EVIDENCE' | 'UNKNOWN'
  purchasePaymentReference?: string
  purchaseReviewPending?: boolean
  purchaseReviewReason?: string
  entryMethod?: 'RATE_DIFFERENCE' | 'ICMS_ST' | 'NO_DEBIT' | 'CONSUMER_DIFAL'
  entryNoDebitConfirmed?: boolean
  entryNoDebitReason?: string
  entryApplicationConfirmed?: boolean
  entryBaseConfirmed?: boolean
  entryBaseAmount?: string
  entryInterstateRate?: string
  destinationReviewReason?: string
  entryInternalRate?: string
  destination?: 'RESALE' | 'INDUSTRIALIZATION' | 'FIXED_ASSET' | 'OWN_USE'
  destinationBasis?: 'ASSUMED_RESALE' | 'CONFIRMED'
  recipientIsIcmsTaxpayer?: boolean
  constructionCompany?: boolean
  petroleumOrFuel?: boolean
  ordinaryTaxTreatmentConfirmed?: boolean
  discountTreatment?: 'UNCONDITIONAL' | 'CONDITIONAL'
  ipiTreatment?: 'INCLUDED' | 'EXCLUDED'
  stApplicableConfirmed?: boolean
  stBuyerLiabilityConfirmed?: boolean
  stMvaFallbackConfirmed?: boolean
  stSimpleDeductionConfirmed?: boolean
  stCatalogRowId?: string
  stClassificationConfirmed?: boolean
  stClassificationReason?: string
  stMvaPercent?: string
  stInternalRate?: string
  stOwnOperationRate?: string
  stMvaMode?: 'MANUAL_APPLIED' | 'CATALOG_ORIGINAL' | 'CATALOG_IMPORT_4' | 'CATALOG_INTERSTATE' | 'SPECIFIC_RULE'
  stSpecificRuleConfirmed?: boolean
  stSpecificEffectiveRate?: string
  stFuelCategory?: 'PETROLEUM_NONINCIDENCE' | 'SHALE_OIL' | 'OTHER'
  stFuelArt50OperationBaseConfirmed?: boolean
  stFuelMonophaseConfirmed?: boolean
  stVehicleNewForResaleConfirmed?: boolean
  stVehicleMvaFallbackConfirmed?: boolean
  stVehicleImportedConfirmed?: boolean
  stVehicleImportPriceFloorConfirmed?: boolean
  stSupplierNormalConfirmed?: boolean
  fcpStApplicableConfirmed?: boolean
  stInternalRateIncludesFcp?: boolean
}

export interface ItemFiscalQuestion {
  blockedAnswer?: { value: string; reason: string }
  field: keyof ItemFiscalAnswers
  label: string
  options?: readonly { value: string; label: string }[]
  inputType?: 'decimal' | 'text'
  suggestedValue?: string
}

export interface SpecificStMvaSummary {
  status: 'CALCULATED' | 'PENDING_DATA' | 'PENDING_RULE' | 'UNSUPPORTED'
  sector: 'FUEL' | 'VEHICLE'; article: 11 | 29; reason?: string
  originalMvaPercent?: string; appliedMvaPercent?: string
  legalBasis: string; sourceUrl: string
}
export interface ItemFiscalContext {
  entryAutomationReview?: EntryAutomationReview
  /** Simulação isolada: não integra os totais nem confirma classificação ou obrigação fiscal. */
  entryClassificationPreview?: ItemCalculationSummary
  xmlFinalConsumerIndicator?: string
  entryLegislationHint?: { reason: string; sourceUrl: string }
  consumerDifalSuggestions?: { operationAmount?: string; internalRate?: string; interstateRate?: string }
  destinationAssumption?: string
  entryRateDifferenceAvailable?: boolean
  xmlCalculationAvailable?: boolean
  automaticCalculationNotice?: string
  manualReviewBlockedReason?: string
  purchaseReviewCompany?: { cnpj: string; name?: string }
  xmlData?: readonly { label: string; value: string }[]
  commonScenario?: { finalConsumerIndicator?: string }
  stMvaCandidates?: readonly { id: string; cest: string; description: string; originalMvaPercent: string; suggested: boolean }[]
  matchingBatchItems?: readonly { documentId: string; documentNumber: string; itemNumber: string; description?: string }[]
  appliedBatchItems?: number
  matchingNoteItems?: readonly { itemNumber: string; description?: string; productCode?: string }[]
  appliedItemNumbers?: readonly string[]
  stSpecificMva?: SpecificStMvaSummary
  stMvaReference?: {
    status: string; reason?: string; catalogId?: string; catalogVersion?: number
    ruleId?: string; description?: string; originalMvaPercent?: string; validFrom?: string
    verifiedThrough?: string; sourceUrl?: string; legalBasis?: string
  }
  reuseAvailable?: boolean
  reuseNotice?: string
  definitionId?: string
  answers: ItemFiscalAnswers
  questions: readonly ItemFiscalQuestion[]
  blockedReason?: string
  runId?: string
  xmlFacts: readonly string[]
  calculation: ItemCalculationSummary
}

export interface EntryAutomationReview {
  category: 'PREVIOUS_ST' | 'DESTINATION' | 'REVOKED_ST' | 'CLASSIFICATION_SUGGESTION' | 'MISSING_CEST' | 'OUTSIDE_CATALOG'
  title: string
  reason: string
  nextAction: string
  sourceUrl?: string
  proposedCatalogRowId?: string
  proposedCest?: string
}

export interface SaveItemFiscalAnswersInput {
  /** A confirmação final só pode gravar se todos os componentes dos itens escolhidos estiverem calculados. */
  requireCalculated?: boolean
  calculationMode?: 'FISCAL_RULE' | 'XML' | 'AUTOMATIC'
  reuseScope?: 'CURRENT_ITEM' | 'MATCHING_NOTE_ITEMS' | 'MATCHING_BATCH_ITEMS' | 'FUTURE_NOTES'
  expectedDefinitionId?: string
  batchId: string
  documentId: string
  itemNumber: string
  requestId: string
  expectedRunId?: string
  answers: ItemFiscalAnswers
}

export const CALCULATION_INCOMPLETE_PREFIX = 'Cálculo não concluído:'

export type DocumentPurchaseDecision = 'RESALE' | 'OTHER'
export interface SaveDocumentPurchaseDecisionInput {
  batchId: string
  documentId: string
  requestId: string
  expectedRunId?: string
  decision: DocumentPurchaseDecision
}

export type DocumentReviewAction = 'ASSOCIATE' | 'APPROVE_CCE' | 'REOPEN_CCE'
export interface DocumentReviewAudit {
  id: string
  revision: number
  action: DocumentReviewAction
  reason: string
  computer: string
  systemUser: string
  createdAt: string
}
export interface DocumentReviewCandidate {
  id: string
  batchId: string
  batchName: string
  companyId?: string
  companyName?: string
  number: string
  series: string
  issuedAt?: string
  contentHash: string
}
export type DocumentaryStatus = 'UNMATCHED' | 'CONFLICT' | 'ASSOCIATION_PENDING' | 'CANCELED' | 'CCE_PENDING' | 'CCE_APPROVED' | 'REVIEW_PENDING' | 'CLEAR'
export interface DocumentReviewSummary {
  artifact: DocumentArtifactSummary
  candidates: readonly DocumentReviewCandidate[]
  documentId?: string
  status: DocumentaryStatus
  effect: string
  blockedReason?: string
  canAssociate: boolean
  canApproveCce: boolean
  canReopenCce: boolean
  snapshot: string
  history: readonly DocumentReviewAudit[]
}
export interface SaveDocumentReviewInput {
  artifactId: string
  documentId: string
  action: DocumentReviewAction
  reason: string
  expectedSnapshot: string
  requestId: string
}

export interface DocumentArtifactSummary {
  targetBatchId?: string
  sourceBatchId?: string
  sourceBatchName?: string
  environmentCode?: string
  correctionText?: string
  justification?: string
  reviewHistory?: readonly DocumentReviewAudit[]
  id: string
  occurrenceId: string
  documentId?: string
  kind: 'PROTOCOL' | 'EVENT'
  envelope: string
  accessKey: string
  version: string
  association: 'ASSOCIATED' | 'ORPHAN' | 'AMBIGUOUS'
  eventType?: string
  sequence?: string
  statusCode?: string
  statusReason?: string
  protocolNumber?: string
  occurredAt?: string
  responseMatches?: boolean
}

export interface FiscalDocumentSummary {
  purchaseReview?: { decision?: DocumentPurchaseDecision; runId?: string; editable: boolean; xmlFinalConsumerIndicator?: string }
  companyCnpj?: string
  conflictResolution?: DocumentConflictEvidence
  documentaryStatus?: string
  documentaryReason?: string
  companyId?: string
  companyName?: string
  id: string
  accessKey: string
  model: string
  number: string
  series: string
  issuedAt?: string
  environmentCode?: string
  eligibleForProcessing: boolean
  pendingReason?: string
  issuerName?: string
  issuerTaxId?: string
  recipientName?: string
  recipientTaxId?: string
  items: readonly FiscalItemSummary[]
}

export interface RuleAssessmentRunSummary {
  id: string
  number: number
  packId: string
  packVersion: number
  assessedAt: string
  itemCount: number
}

export interface BatchDetail {
  consolidation?: BatchConsolidation
  batch: BatchListItem
  occurrences: readonly BatchOccurrenceSummary[]
  diagnostics: readonly BatchDiagnosticSummary[]
  artifacts: readonly DocumentArtifactSummary[]
  documents: readonly FiscalDocumentSummary[]
  ruleAssessmentRuns: readonly RuleAssessmentRunSummary[]
  originalAssessmentPack?: { id: string; version: number }
}

export type ConsolidationPerspective = 'SALES' | 'PURCHASES' | 'UNDETERMINED'
export interface ConsolidationCounts {
  documents: number; items: number; calculated: number; pending: number; unsupported: number; excluded: number
  declaredMissing: number; declaredInvalid: number; deferredMissing: number
  divergentItems: number; withinToleranceItems: number; comparableItems: number
}
export interface ConsolidationTotals {
  calculatedBase: string; calculatedIcms: string; declaredIcms: string; deferredIcms: string
  comparedCalculatedIcms: string; comparedDeclaredIcms: string; difference: string; absoluteDifferences: string
}
export interface ConsolidationGroup {
  component?: TaxComponent
  companyId?: string; companyName?: string; period?: string
  environment: '1' | '2' | 'UNKNOWN'
  perspective: ConsolidationPerspective
  authorization: 'WITH_PROTOCOL' | 'UNVERIFIED'
  counts: ConsolidationCounts
  totals: ConsolidationTotals
  purchaseCredit: 'NOT_CALCULATED'
}
export interface MonthlyConferenceInput { companyId: string; period: string }
export interface MonthlyConference {
  companyId: string; companyName: string; period: string
  batches: readonly { id: string; name: string; status: string }[]
  summary: BatchConsolidation
  documents: readonly { id: string; batchId: string }[]
}

export interface ConsolidationEvidence {
  component?: TaxComponent
  batchId?: string

  documentId: string; itemNumber: string; accessKey: string; documentNumber: string
  companyId?: string; period?: string; environment: '1' | '2' | 'UNKNOWN'
  perspective: ConsolidationPerspective; authorization: 'WITH_PROTOCOL' | 'UNVERIFIED'
  status: 'CALCULATED' | 'PENDING' | 'UNSUPPORTED' | 'EXCLUDED'
  reasons: readonly string[]
  runId?: string; engineVersion?: string
  calculatedIcms?: string; declaredIcms?: string; deferredIcms?: string
  exactCalculatedIcms?: string
  comparison?: NonNullable<ItemCalculationSummary['comparisons']>[number]
  comparisons?: ItemComponentCalculationSummary['comparisons']
}
export interface BatchConsolidation {
  schemaVersion: 1; batchId: string; generatedAt: string
  basis: 'LATEST_SAVED_CALCULATIONS'
  character: 'CONFERENCE_ONLY'
  groups: readonly ConsolidationGroup[]
  evidence: readonly ConsolidationEvidence[]
  counts: ConsolidationCounts
}

export type PackEntity = 'companies' | 'profiles' | 'products' | 'rules'
export type PackConflictChoice = 'KEEP_LOCAL' | 'USE_PACKAGE'
export interface PackPreviewRow {
  key: string
  entity: PackEntity
  label: string
  status: 'NEW' | 'SAME' | 'CONFLICT' | 'BLOCKED'
  reason?: string
  canUsePackage: boolean
  differences: readonly { field: string; local: string; incoming: string }[]
}
export interface PackImportPreview {
  token: string
  fileName: string
  createdAt: string
  appVersion: string
  counts: Record<PackEntity, number>
  rows: readonly PackPreviewRow[]
}
export interface PackImportInput {
  token: string
  choices: Readonly<Record<string, PackConflictChoice>>
}
export interface PackImportResult { created: number; updated: number; kept: number }
export interface PackExportResult { path: string; counts: Record<PackEntity, number> }

export interface BackupStatus {
  automaticCopiesToKeep: number
  lastCleanupAt?: string
  lastCleanupRemoved?: number
  cleanupError?: string

  enabled: boolean
  hour: number
  destination?: string
  lastBackupAt?: string
  lastBackupPath?: string
  lastError?: string
  busy: boolean
}

/** O que o renderer sabe da sessão com a API: só quem entrou. O token fica no processo main. */
export interface AuthSession {
  email: string
  /** Papel na API de doações (US11). Só decide o que a tela mostra; quem protege é a API. */
  role: 'SUPPORTER' | 'ADMIN'
}

/** Um pedido na lista "Doações recebidas" (só ADMIN). */
export interface ReceivedDonationSummary {
  orderId: string
  amount: string
  currency: 'BRL'
  status: string
  createdAt: string
  ownerEmail: string | null
}

export interface AuthCredentials {
  email: string
  password: string
}

export interface DesktopApi {
  registerAccount(input: AuthCredentials): Promise<AuthSession>
  signIn(input: AuthCredentials): Promise<AuthSession>
  signOut(): Promise<void>
  getAuthSession(): Promise<AuthSession | null>
  onSessionExpired(listener: () => void): () => void
  listReceivedDonations(): Promise<readonly ReceivedDonationSummary[]>
  getCurrentDonation(intent: string): Promise<DonationOrderSummary | null>
  createDonation(input: CreateDonationInput): Promise<DonationOrderSummary | DonationInputError>
  retryDonation(input: { orderId: string; intent: string; operation: string }): Promise<DonationOrderSummary>
  openDonationCheckout(url: string): Promise<void>
  listDonationOptions(): Promise<readonly DonationOption[]>
  startCardDonation(input: { intent: string; optionId: string }): Promise<DonationOrderSummary>
  getCardDonation(input: { orderId: string; intent: string }): Promise<DonationOrderSummary | null>
  /** Abre a janela isolada do checkout e resolve, ao fechá-la, com a situação atual do pedido. */
  openCardCheckout(input: { orderId: string; intent: string }): Promise<DonationOrderSummary | null>
  listDocumentConflicts(): Promise<readonly DocumentConflictSummary[]>
  saveConflictResolution(input: SaveConflictResolutionInput): Promise<DocumentConflictSummary>
  listDocumentReviews(): Promise<readonly DocumentReviewSummary[]>
  saveDocumentReview(input: SaveDocumentReviewInput): Promise<DocumentReviewSummary>
  getMonthlyConference(input: MonthlyConferenceInput): Promise<MonthlyConference>
  exportMonthlyExcel(input: MonthlyConferenceInput): Promise<{ path: string } | null>

  exportPack(): Promise<PackExportResult | null>
  previewPack(): Promise<PackImportPreview | null>
  importPack(input: PackImportInput): Promise<PackImportResult>
  discardPack(token: string): Promise<void>
  pauseBatchOperation(operationId: string): Promise<boolean>
  listRecoverableImports(): Promise<readonly RecoverableImport[]>
  resumeImport(id: string, operationId: string): Promise<CreatedBatchSummary>
  setBackupRetention(count: number): Promise<BackupStatus>
  restoreBackup(): Promise<boolean>
  getBackupStatus(): Promise<BackupStatus>
  createBackup(): Promise<BackupStatus | null>

  getVersion(): Promise<string>
  getWorkspace(): Promise<WorkspaceState>
  listRegistrationAudit(filter?: RegistrationAuditFilter): Promise<readonly RegistrationAuditEvent[]>
  createOrganization(input: CreateOrganizationInput): Promise<OrganizationSummary>
  renameOrganization(input: RenameOrganizationInput): Promise<OrganizationSummary>
  createCompany(input: CreateCompanyInput): Promise<CompanySummary>
  updateCompany(input: UpdateCompanyRegistrationInput): Promise<CompanySummary>
  inactivateCompany(input: RegistrationMutationInput): Promise<CompanySummary>
  reactivateCompany(input: RegistrationMutationInput): Promise<CompanySummary>
  listFiscalProfiles(companyId: string): Promise<readonly FiscalProfileSummary[]>
  listFiscalProfileSuggestions(companyId: string): Promise<readonly FiscalProfileSuggestion[]>
  createSuggestedFiscalProfile(input: CreateSuggestedFiscalProfileInput): Promise<CreateSuggestedFiscalProfileResult>
  getBuiltinRulePack(): Promise<BuiltinRulePackSummary>
  listVersionedRules(): Promise<readonly VersionedRuleSummary[]>
  createRuleDraft(input: CreateRuleDraftInput): Promise<VersionedRuleSummary>
  updateRuleDraft(input: UpdateRuleDraftInput): Promise<VersionedRuleSummary>
  createRuleVersion(input: RuleVersionMutationInput): Promise<VersionedRuleSummary>
  approveRule(input: RuleVersionMutationInput): Promise<VersionedRuleSummary>
  revokeRule(input: RevokeRuleInput): Promise<VersionedRuleSummary>
  listRuleAudit(versionId: string): Promise<readonly RuleAuditSummary[]>
  createFiscalProfile(input: CreateFiscalProfileInput): Promise<FiscalProfileSummary>
  updateFiscalProfile(input: UpdateFiscalProfileRegistrationInput): Promise<FiscalProfileSummary>
  inactivateFiscalProfile(input: RegistrationMutationInput): Promise<FiscalProfileSummary>
  reactivateFiscalProfile(input: RegistrationMutationInput): Promise<FiscalProfileSummary>
  listSupplierProducts(companyId: string): Promise<readonly SupplierProductSummary[]>
  saveSupplierProduct(input: SaveSupplierProductInput): Promise<SupplierProductSummary>
  updateSupplierProduct(input: UpdateSupplierProductRegistrationInput): Promise<SupplierProductSummary>
  inactivateSupplierProduct(input: RegistrationMutationInput): Promise<SupplierProductSummary>
  reactivateSupplierProduct(input: RegistrationMutationInput): Promise<SupplierProductSummary>
  selectSources(): Promise<SelectedSource[]>
  inspectSources(sources: readonly SelectedSource[], operationId: string): Promise<BatchPreparation>
  createBatch(input: CreateBatchInput): Promise<CreatedBatchSummary>
  cancelBatchOperation(operationId: string): Promise<boolean>
  onBatchProgress(listener: (progress: BatchOperationProgress) => void): () => void
  listBatches(): Promise<readonly BatchListItem[]>
  getDashboard(): Promise<readonly DashboardBatchSummary[]>
  exportBatchExcel(batchId: string): Promise<{ path: string } | null>
  getBatchDetail(batchId: string, runId?: string): Promise<BatchDetail>
  reassessBatchRules(batchId: string): Promise<RuleAssessmentRunSummary>
  getItemFiscalContext(batchId: string, documentId: string, itemNumber: string): Promise<ItemFiscalContext>
  saveItemFiscalAnswers(input: SaveItemFiscalAnswersInput): Promise<ItemFiscalContext>
  saveDocumentPurchaseDecision(input: SaveDocumentPurchaseDecisionInput): Promise<void>
  applyReusableFiscalAnswers(batchId: string): Promise<number>
}

export interface ConflictResolutionAudit {
  id: string; revision: number; action: 'SELECT' | 'REOPEN'; documentId: string
  reason: string; computer: string; systemUser: string; createdAt: string
}
export interface DocumentConflictEvidence {
  contentHash: string; sourceBatchId: string; sourceBatchName: string; sourceFileName: string
  status: 'PENDING' | 'RESOLVED' | 'STALE'
  chosenDocumentId?: string
  chosenContentHash?: string
  selected: boolean
  reason: string
  history: readonly ConflictResolutionAudit[]
}
export interface ConflictComparisonField {
  path: string; label: string; values: readonly (string | null)[]; different: boolean
}
export interface ConflictVersion {
  id: string; batchId: string; batchName: string; fileName: string; receivedAt: string
  companyId?: string; companyName?: string; number: string; series: string; issuedAt?: string
  contentHash: string; canSelect: boolean; blockedReason?: string
  protocol?: string; protocolStatus?: string; itemCount: number
}
export interface DocumentConflictSummary {
  accessKey: string; environmentCode: string; status: DocumentConflictEvidence['status']
  versions: readonly ConflictVersion[]; fields: readonly ConflictComparisonField[]
  chosenDocumentId?: string; chosenContentHash?: string
  snapshot: string; canReopen: boolean; history: readonly ConflictResolutionAudit[]
}
export interface SaveConflictResolutionInput {
  accessKey: string; environmentCode: string; documentId: string; action: 'SELECT' | 'REOPEN'
  reason: string; expectedSnapshot: string; requestId: string
}

/** Divergências de base e alíquota também exigem conferência, independentemente do valor. */
export function consolidationEvidenceDivergent(evidence: ConsolidationEvidence): boolean {
  return evidence.comparison?.status === 'DIFFERENT' || Boolean(evidence.comparisons?.some(comparison => comparison.status === 'DIFFERENT'))
}

/** Rótulo compartilhado dos componentes, sem somar tributos distintos. */
export function taxComponentLabel(component?: TaxComponent): string {
  return component === 'ICMS_ENTRY' ? 'Diferencial de entrada' : component === 'FCP_ST' ? 'FCP-ST' : component === 'ICMS_ST' ? 'ICMS-ST' : 'ICMS'
}
