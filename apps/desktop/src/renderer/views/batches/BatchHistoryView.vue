<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { RecoverableImport } from '@motor/contracts'
import AppIcon from '../../components/ui/AppIcon.vue'
import PavilionSelect from '../../components/ui/PavilionSelect.vue'
import { desktopErrorMessage, RendererErrorMessage } from '../../concerns/ipc/error-messages'
import { filterHistory, groupHistory, historyStatus } from '../../concerns/batches/batch-history'
import { useBatchesStore } from '../../stores/batches'
import { useWorkspaceStore } from '../../stores/workspace'
import { useBatchProgress } from '../../concerns/batches/use-batch-progress'

const route = useRoute()
const router = useRouter()
const batchesStore = useBatchesStore()
const { batches } = storeToRefs(batchesStore)
const workspaceStore = useWorkspaceStore()
const { workspace } = storeToRefs(workspaceStore)
const recoveries = ref<readonly RecoverableImport[]>([])
const loading = ref(true)
const loaded = ref(false)
watch([loaded, () => route.query.buscar], ([ready, focus]) => {
  if (ready && focus === '1') document.getElementById('batch-history-search')?.focus()
}, { flush: 'post' })
const loadError = ref('')
const operationError = ref('')
const resuming = ref('')
const operationId = ref('')
const progress = useBatchProgress(operationId)

function queryFilter(name: string) {
  return computed({
    get: () => typeof route.query[name] === 'string' ? route.query[name] as string : '',
    set: (value: string) => { void router.replace({ query: { ...route.query, [name]: value || undefined } }) },
  })
}
const search = queryFilter('q')
const selectedCompany = queryFilter('companyId')
const selectedPeriod = queryFilter('period')
const selectedStatus = queryFilter('status')
const filters = computed(() => ({ search: search.value, companyId: selectedCompany.value, period: selectedPeriod.value, status: selectedStatus.value }))
const hasFilters = computed(() => Object.values(filters.value).some(Boolean))
const visibleBatches = computed(() => filterHistory(batches.value, workspace.value.companies, filters.value))
const selectedBatchId = ref('')
const entries = computed(() => visibleBatches.value.map(batch => ({ batch, status: historyStatus(batch) })))
const selectedEntry = computed(() => entries.value.find(entry => entry.batch.id === selectedBatchId.value) ?? entries.value[0])
const periodOptions = computed(() => [
  { value: '', label: 'Todos os períodos' },
  ...groupHistory(batches.value).map(group => ({ value: group.key, label: group.label })),
])
const companyOptions = computed(() => [
  { value: '', label: 'Todas as empresas' },
  ...workspace.value.companies.map(company => ({
    value: company.id,
    label: (company.tradeName || company.legalName) + (company.active ? '' : ' · Inativa'),
  })).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
])
const statusOptions = [
  { value: '', label: 'Todas as situações' },
  { value: 'attention', label: 'A conferir' },
  { value: 'complete', label: 'Concluídos' },
  { value: 'processing', label: 'Em importação' },
  { value: 'stopped', label: 'Interrompidos ou com falha' },
  { value: 'excluded', label: 'Fora do cálculo' },
  { value: 'files', label: 'Sem notas' },
]
const metrics = computed(() => {
  const statuses = batches.value.map(batch => historyStatus(batch).group)
  return [
    { value: '', label: 'Todos os lotes', icon: 'archive', count: statuses.length },
    { value: 'attention', label: 'A conferir', icon: 'search', count: statuses.filter(status => status === 'attention').length },
    { value: 'complete', label: 'Concluídos', icon: 'document-check', count: statuses.filter(status => status === 'complete').length },
  ]
})
const dateOnly = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const dateAndTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short' })

function number(value: number): string { return value.toLocaleString('pt-BR') }
function importDate(value: string, includeTime = false): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Data não informada'
  return (includeTime ? dateAndTime : dateOnly).format(date)
}
function environment(code?: string): string {
  return code === '1' ? 'Produção' : code === '2' ? 'Homologação' : 'Ambiente não informado'
}
function sourceType(name?: string): string {
  return name?.trim().toLowerCase().endsWith('.zip') ? 'ZIP' : name?.trim().toLowerCase().endsWith('.xml') ? 'XML' : ''
}
function clearFilters(): void {
  void router.replace({ query: { ...route.query, q: undefined, companyId: undefined, period: undefined, status: undefined } })
}
async function load(): Promise<void> {
  loading.value = true; loadError.value = ''
  try {
    const [savedRecoveries] = await Promise.all([
      window.desktopApi.listRecoverableImports(), batchesStore.refreshBatches(), workspaceStore.refreshWorkspace(),
    ])
    recoveries.value = savedRecoveries
    loaded.value = true
  } catch (cause) { loadError.value = desktopErrorMessage(cause, RendererErrorMessage.BATCH_LIST_LOAD) }
  finally { loading.value = false }
}
async function resume(id: string): Promise<void> {
  operationError.value = ''; resuming.value = id; operationId.value = crypto.randomUUID()
  try { await window.desktopApi.resumeImport(id, operationId.value) }
  catch (cause) { operationError.value = desktopErrorMessage(cause, 'Não foi possível retomar o lote.') }
  finally { resuming.value = ''; operationId.value = ''; progress.value = null; await load() }
}
async function pause(): Promise<void> {
  try { await window.desktopApi.pauseBatchOperation(operationId.value) }
  catch (cause) { operationError.value = desktopErrorMessage(cause, 'Não foi possível pausar.') }
}
onMounted(load)
</script>

<template>
  <section class="batch-history" :aria-busy="loading">
    <header class="history-heading">
      <div><h2>Histórico de lotes</h2><p>Consulte importações, cálculos e pendências.</p></div>
      <div class="history-heading-actions">
        <button class="history-refresh" type="button" :disabled="loading || !!resuming" @click="load">Atualizar</button>
        <RouterLink class="button primary" to="/lotes/novo"><AppIcon name="plus" />Novo lote</RouterLink>
      </div>
    </header>

    <p v-if="loadError" class="form-error history-error" role="alert">{{ loadError }} <button type="button" :disabled="loading || !!resuming" @click="load">Tentar novamente</button></p>
    <p v-if="operationError" class="form-error history-error" role="alert">{{ operationError }}</p>
    <p v-if="loading && !loaded" class="history-loading" role="status">Carregando o histórico…</p>

    <template v-if="loaded">
      <div class="history-metrics" role="group" aria-label="Filtrar pela situação do lote">
        <button v-for="metric in metrics" :key="metric.value" type="button" :aria-pressed="selectedStatus === metric.value" @click="selectedStatus = metric.value">
          <span class="history-icon"><AppIcon :name="metric.icon" /></span>
          <span><strong>{{ number(metric.count) }}</strong><small>{{ metric.label }}</small></span>
        </button>
      </div>

      <section v-if="recoveries.length" class="history-recoveries" aria-label="Importações a retomar">
        <article v-for="recovery in recoveries" :key="recovery.id" class="history-recovery">
          <div class="history-recovery-copy"><h3>Importação interrompida</h3><p>{{ recovery.originalName }}</p><small>{{ number(recovery.stagedEntries) }} de {{ number(recovery.totalEntries) }} entradas preservadas. Mantenha os arquivos de origem no mesmo local.</small></div>
          <button class="button secondary" type="button" :disabled="!!resuming || loading || !!recovery.error" @click="resume(recovery.id)">Retomar importação</button>
          <p v-if="recovery.error" class="history-recovery-message" role="alert">{{ recovery.error }}</p>
          <div v-if="resuming === recovery.id" class="history-recovery-progress"><p role="status">{{ progress?.phase === 'SAVING' ? 'Salvando lote…' : 'Retomando…' }} {{ number(progress?.completed ?? 0) }} / {{ number(progress?.total ?? recovery.totalEntries) }}</p><button class="button secondary" type="button" :disabled="progress?.phase === 'SAVING'" @click="pause">Pausar</button></div>
        </article>
      </section>

      <div class="history-tools">
        <label class="history-search">
          <span>Busca</span>
          <span class="history-search-field"><AppIcon name="search" /><input id="batch-history-search" v-model="search" type="search" placeholder="Lote ou empresa"></span>
        </label>
        <PavilionSelect v-model="selectedPeriod" label="Período" icon="calendar" :options="periodOptions" hide-indicator />
        <PavilionSelect v-model="selectedCompany" label="Empresa" icon="companies" :options="companyOptions" hide-indicator />
        <PavilionSelect v-model="selectedStatus" label="Situação" icon="settings" :options="statusOptions" hide-indicator />
        <button type="button" class="history-clear" :disabled="!hasFilters" @click="clearFilters">Limpar filtros</button>
      </div>

      <header class="history-queue-heading">
        <div><h3>Fila de conferência</h3><p>Selecione um lote para consultar o resumo.</p></div>
        <span role="status">{{ number(entries.length) }} {{ entries.length === 1 ? 'lote' : 'lotes' }}<template v-if="hasFilters"> de {{ number(batches.length) }}</template></span>
      </header>

      <article v-if="!batches.length" class="history-empty"><AppIcon name="archive" /><h3>Seu histórico começa no primeiro lote.</h3><p>Importe XMLs ou um ZIP para consultar as notas e acompanhar a conferência.</p><RouterLink class="button primary" to="/lotes/novo">Importar primeiro lote</RouterLink></article>
      <article v-else-if="!selectedEntry" class="history-empty"><AppIcon name="search" /><h3>Nenhum lote corresponde aos filtros</h3><p>Experimente outra busca, empresa, período ou situação.</p><button type="button" class="button secondary" @click="clearFilters">Limpar filtros</button></article>

      <div v-else class="history-desk">
        <section class="history-queue" aria-label="Lotes para consulta">
          <button v-for="{ batch, status } in entries" :key="batch.id" class="history-entry" type="button" :aria-pressed="selectedEntry.batch.id === batch.id" @click="selectedBatchId = batch.id">
            <span class="history-icon"><AppIcon name="archive" /></span>
            <span class="history-entry-name">
              <strong>{{ batch.originalName || 'Lote sem nome' }}</strong>
              <small>{{ batch.companyName || 'Empresa não informada' }}</small>
            </span>
            <span class="history-entry-meta">
              <time :datetime="batch.receivedAt">{{ importDate(batch.receivedAt) }}</time>
              <span class="history-badge" :class="status.tone">{{ status.label }}</span>
            </span>
          </button>
        </section>

        <section class="history-preview" aria-label="Resumo do lote selecionado">
          <header class="history-preview-heading" aria-live="polite">
            <span class="history-badge" :class="selectedEntry.status.tone">{{ selectedEntry.status.label }}</span>
            <h3>{{ selectedEntry.batch.originalName || 'Lote sem nome' }}</h3>
            <p>{{ selectedEntry.batch.companyName || 'Empresa não informada' }} · {{ importDate(selectedEntry.batch.receivedAt, true) }}</p>
          </header>
          <div class="history-preview-body">
            <dl class="history-preview-counts">
              <div><dt>Notas recebidas</dt><dd>{{ number(selectedEntry.batch.counts.receivedNotes) }}</dd></div>
              <div><dt>Calculadas</dt><dd>{{ number(selectedEntry.batch.counts.calculatedNotes) }}</dd></div>
              <div><dt>Itens a conferir</dt><dd>{{ number(selectedEntry.batch.counts.pendingItems + selectedEntry.batch.counts.divergentItems) }}</dd></div>
            </dl>
            <p class="history-preview-source">
              {{ number(selectedEntry.batch.totalFiles) }} arquivo(s) · {{ environment(selectedEntry.batch.environmentCode) }}<template v-if="sourceType(selectedEntry.batch.originalName)"> · {{ sourceType(selectedEntry.batch.originalName) }}</template>
            </p>
            <ul class="history-preview-findings" v-if="selectedEntry.batch.counts.reviewNotes || selectedEntry.batch.counts.excludedNotes || selectedEntry.batch.counts.blockedNotes || selectedEntry.batch.totalPendencies">
              <li v-if="selectedEntry.batch.counts.reviewNotes">{{ number(selectedEntry.batch.counts.reviewNotes) }} nota(s) em revisão documental</li>
              <li v-if="selectedEntry.batch.counts.excludedNotes + selectedEntry.batch.counts.blockedNotes">{{ number(selectedEntry.batch.counts.excludedNotes + selectedEntry.batch.counts.blockedNotes) }} nota(s) fora do cálculo</li>
              <li v-if="selectedEntry.batch.totalPendencies">{{ number(selectedEntry.batch.totalPendencies) }} diagnóstico(s) de importação</li>
            </ul>
            <RouterLink class="button secondary history-open" :to="'/lotes/' + selectedEntry.batch.id">Ver lote</RouterLink>
          </div>
        </section>
      </div>
    </template>
  </section>
</template>

<style scoped>
.batch-history { max-width: 1180px; margin: 0 auto; }
.history-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
.history-heading h2 { margin: 0; color: #182845; font-size: 29px; line-height: 1.15; letter-spacing: -.04em; }
.history-heading p, .history-queue-heading p { margin: 4px 0 0; color: #536986; font-size: 12px; }
.history-heading-actions { display: flex; align-items: center; gap: 8px; flex: none; }
.history-heading-actions .button { gap: 7px; }
.history-refresh, .history-clear { padding: 0 11px; border: 1px solid #cdd9ed; border-radius: 9px; background: #fff; color: #354e7b; font-size: 12px; font-weight: 650; cursor: pointer; white-space: nowrap; }
.history-refresh { min-height: 42px; }
.history-clear { min-height: 45px; }
.history-refresh:hover:not(:disabled), .history-clear:hover:not(:disabled) { border-color: #9aaddd; background: #eef3ff; }
.history-refresh:disabled, .history-clear:disabled { opacity: .55; cursor: default; }
.history-metrics { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 11px; margin-bottom: 15px; }
.history-metrics button { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 11px; text-align: left; border: 1px solid #dce5f2; border-radius: 12px; background: #fff; color: #233b62; cursor: pointer; }
.history-metrics button:hover { background: #f5f8ff; }
.history-metrics button[aria-pressed="true"] { border-color: #a9baea; background: #eef3fd; }
.history-metrics strong { display: block; font-size: 22px; line-height: 1.1; letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.history-metrics small { display: block; color: #536986; font-size: 11px; margin-top: 2px; }
.history-icon { display: grid; place-items: center; width: 31px; height: 31px; flex: none; border-radius: 8px; color: #4057bd; background: #eaf0fc; }
.history-icon .app-icon { width: 16px; height: 16px; }
.history-error { margin-bottom: 16px; }
.history-error button { border: 0; background: transparent; color: inherit; text-decoration: underline; font: inherit; cursor: pointer; }
.history-loading { padding: 22px; color: #77879f; font-size: 13px; }
.history-tools { display: grid; grid-template-columns: minmax(0,1.32fr) minmax(0,.88fr) minmax(0,1fr) minmax(0,.86fr) auto; gap: 9px; align-items: end; margin-bottom: 17px; }
.history-search { display: grid; gap: 5px; min-width: 0; color: #536581; font-size: 12px; font-weight: 650; }
.history-search > span:first-child { padding-left: 2px; }
.history-search-field { display: flex; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid #cedaee; border-radius: 10px; background: white; }
.history-search-field .app-icon { width: 16px; height: 16px; color: #4864a0; }
.history-search-field input { min-height: 43px; width: 100%; min-width: 0; border: 0; padding: 0; background: transparent; color: #25395c; font-size: 13px; }
.history-search-field input::placeholder { color: #5c708f; }
.history-search-field:focus-within { border-color: #536edc; outline: 2px solid #536edc; outline-offset: 2px; }
.history-search-field input:focus { outline: 0; }
.history-queue-heading { display: flex; align-items: end; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.history-queue-heading h3 { margin: 0; color: #1a2d4f; font-size: 16px; letter-spacing: -.02em; }
.history-queue-heading > span { color: #506584; font-size: 12px; white-space: nowrap; }
.history-desk { display: grid; grid-template-columns: minmax(0,1.2fr) minmax(280px,1fr); align-items: start; gap: 13px; }
.history-queue, .history-preview { background: #fff; border: 1px solid #dae4f1; border-radius: 14px; box-shadow: 0 5px 15px #20376009; min-width: 0; }
.history-queue { display: grid; gap: 3px; align-content: start; max-height: 490px; overflow: auto; padding: 6px; }
.history-entry { display: flex; align-items: center; gap: 9px; min-width: 0; min-height: 57px; width: 100%; padding: 9px; text-align: left; color: #263b64; border: 1px solid transparent; background: transparent; border-radius: 9px; cursor: pointer; }
.history-entry:hover { background: #f3f6fd; }
.history-entry[aria-pressed="true"] { border-color: #b0bfe9; background: #eaf0ff; }
.history-entry-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.history-entry-name strong { display: block; font-weight: 700; font-size: 13px; }
.history-entry-name small { display: block; color: #516886; font-size: 11px; margin-top: 3px; }
.history-entry-meta { display: flex; align-items: center; justify-content: end; flex-wrap: wrap; gap: 5px 8px; max-width: 48%; color: #486183; font-size: 11px; }
.history-entry-meta time { white-space: nowrap; font-variant-numeric: tabular-nums; }
.history-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 6px; border-radius: 6px; color: #486080; background: #edf2fa; font-size: 10px; font-weight: 700; overflow-wrap: anywhere; }
.history-badge::before { content: ''; width: 6px; height: 6px; flex: none; border-radius: 50%; background: currentColor; }
.history-badge.success { color: #286d59; background: #e5f4ed; }
.history-badge.warning { color: #85591f; background: #fff0d9; }
.history-preview { overflow: hidden; }
.history-preview-heading { padding: 16px; color: #f3f7ff; background: linear-gradient(120deg,#152846,#263e74); }
.history-preview-heading h3 { font-size: 18px; margin: 8px 0 3px; letter-spacing: -.02em; overflow-wrap: anywhere; }
.history-preview-heading p { color: #d7e2fb; margin: 0; font-size: 12px; overflow-wrap: anywhere; }
.history-preview-body { padding: 14px; }
.history-preview-counts { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 7px; margin: 0 0 12px; }
.history-preview-counts > div { padding: 8px; border-radius: 8px; background: #eef3fd; }
.history-preview-counts dt { color: #4f6585; font-size: 11px; }
.history-preview-counts dd { margin: 3px 0 0; color: #263d62; font-size: 22px; font-weight: 750; font-variant-numeric: tabular-nums; }
.history-preview-source, .history-preview-findings { margin: 0 0 10px; color: #506584; font-size: 12px; }
.history-preview-findings { padding-left: 17px; }
.history-preview-findings li + li { margin-top: 4px; }
.history-open { margin-top: 3px; }
.history-empty { padding: 36px 20px; text-align: center; border: 1px dashed #d9e1ee; border-radius: 11px; color: #6f8099; }
.history-empty > .app-icon { width: 28px; height: 28px; color: #96a7c5; }
.history-empty h3 { margin: 13px 0 8px; font-size: 17px; color: #4a6080; }
.history-empty p { margin: 0 0 18px; font-size: 12px; line-height: 1.6; }
.history-recoveries { display: grid; gap: 10px; margin-bottom: 22px; }
.history-recovery { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 15px; padding: 17px; border: 1px solid #e8dcc1; border-radius: 11px; background: #fffcf6; }
.history-recovery-copy { flex: 1; min-width: 220px; }
.history-recovery h3 { margin: 0 0 6px; color: #8c682d; font-size: 13px; }
.history-recovery-copy p { margin: 0 0 5px; color: #6f7782; font-size: 12px; overflow-wrap: anywhere; }
.history-recovery-copy small { color: #948773; font-size: 10px; line-height: 1.5; }
.history-recovery-message { width: 100%; margin: 0; color: #9c542c; font-size: 12px; }
.history-recovery-progress { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; border-top: 1px solid #ede4d3; padding-top: 12px; }
.history-recovery-progress p { margin: 0; color: #8c764f; font-size: 12px; }
.history-refresh:focus-visible, .history-clear:focus-visible, .history-error button:focus-visible, .history-entry:focus-visible, .history-metrics button:focus-visible, .history-open:focus-visible { outline: 2px solid #5973db; outline-offset: 2px; }
@media (max-width: 1140px) {
  .history-tools { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .history-search { grid-column: span 2; }
  .history-entry-meta { align-items: end; flex-direction: column; }
}
@media (max-width: 820px) {
  .history-desk { grid-template-columns: minmax(0,1fr); }
  .history-queue { max-height: 242px; }
}
@media (max-width: 540px) {
  .history-heading { align-items: flex-start; flex-direction: column; }
  .history-heading h2 { font-size: 25px; }
  .history-tools { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .history-metrics { gap: 6px; }
  .history-metrics button { padding: 7px; }
  .history-metrics .history-icon { display: none; }
}
</style>
