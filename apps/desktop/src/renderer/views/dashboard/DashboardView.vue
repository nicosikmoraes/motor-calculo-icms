<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { BatchDetail, DashboardBatchSummary, DashboardCounts } from '@motor/contracts'
import AppIcon from '../../components/ui/AppIcon.vue'
import PavilionSelect from '../../components/ui/PavilionSelect.vue'
import PavilionWelcome from './PavilionWelcome.vue'
import { RendererErrorMessage } from '../../concerns/ipc/error-messages'
import { useBatchesStore } from '../../stores/batches'
import { useWorkspaceStore } from '../../stores/workspace'

const router = useRouter()
const batchesStore = useBatchesStore()
const { batches } = storeToRefs(batchesStore)
const workspaceStore = useWorkspaceStore()
const { workspace } = storeToRefs(workspaceStore)
const selectedCompany = ref('')
const selectedPeriod = ref('all')
const chartMode = ref<'company' | 'date'>('company')
const loading = ref(true)
const error = ref('')
const loadedAt = ref('')
const latestDetail = ref<BatchDetail>()
const latestBatch = computed(() => batches.value[0])

function emptyCounts(): DashboardCounts {
  return { receivedNotes: 0, calculatedNotes: 0, pendingNotes: 0, excludedNotes: 0, blockedNotes: 0, reviewNotes: 0, pendingItems: 0, divergentItems: 0 }
}
function totalCounts(rows: readonly DashboardCounts[]): DashboardCounts {
  const result = emptyCounts()
  for (const row of rows) for (const field of Object.keys(result) as (keyof DashboardCounts)[]) result[field] += row[field]
  return result
}
function monthKey(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` : 'unknown'
}
function dayKey(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${monthKey(value)}-${String(date.getDate()).padStart(2, '0')}` : 'unknown'
}
function formatDate(value: string, short = false): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', short ? { day: 'numeric', month: 'short' } : { dateStyle: 'short', timeStyle: 'short' }).format(date) : 'Data não informada'
}
const periods = computed(() => [...new Set(batches.value.map(batch => monthKey(batch.receivedAt)))].filter(key => key !== 'unknown').sort().reverse()
  .map(value => ({ value, label: new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(`${value}-15T12:00:00`)) })))
const periodBatches = computed(() => batches.value.filter(batch => selectedPeriod.value === 'all' || monthKey(batch.receivedAt) === selectedPeriod.value))
const visibleBatches = computed(() => periodBatches.value.filter(batch => !selectedCompany.value || batch.companies.some(company => company.companyId === selectedCompany.value))
  .map(batch => ({ ...batch, counts: selectedCompany.value ? totalCounts(batch.companies.filter(company => company.companyId === selectedCompany.value)) : batch.counts })))
const totals = computed(() => totalCounts(visibleBatches.value.map(batch => batch.counts)))
const attentionCount = computed(() => totals.value.pendingItems + totals.value.divergentItems)
const calculatedPercent = computed(() => totals.value.receivedNotes ? Math.round(totals.value.calculatedNotes / totals.value.receivedNotes * 100) : 0)
const noteStatuses = computed(() => [
  { key: 'calculated', label: 'Calculadas', count: totals.value.calculatedNotes },
  { key: 'pending', label: 'Aguardam cálculo', count: totals.value.pendingNotes },
  { key: 'excluded', label: 'Fora do filtro CFOP', count: totals.value.excludedNotes },
  { key: 'blocked', label: 'Fora dos totais', count: totals.value.blockedNotes },
].filter(status => status.key !== 'blocked' || status.count > 0))
const companyOptions = computed(() => [
  { value: '', label: 'Todas as empresas' },
  ...workspace.value.companies.map(company => ({
    value: company.id,
    label: `${company.tradeName || company.legalName} · ${company.state}${company.active ? '' : ' · Inativa'}`,
  })),
])
const periodOptions = computed(() => [{ value: 'all', label: 'Todo o histórico' }, ...periods.value])
const companyNames = computed(() => new Map(workspace.value.companies.map(company => [company.id, company.tradeName || company.legalName])))
const chartGroups = computed(() => {
  if (chartMode.value === 'company') {
    const groups = new Map<string, DashboardCounts>()
    for (const batch of visibleBatches.value) for (const company of batch.companies) {
      if (selectedCompany.value && company.companyId !== selectedCompany.value) continue
      const key = company.companyId ?? ''
      groups.set(key, totalCounts([groups.get(key) ?? emptyCounts(), company]))
    }
    return [...groups].map(([id, counts]) => ({ id, label: companyNames.value.get(id) ?? 'Sem empresa associada', counts }))
      .sort((a, b) => b.counts.receivedNotes - a.counts.receivedNotes || a.label.localeCompare(b.label, 'pt-BR'))
  }
  const groups = new Map<string, { date: string; counts: DashboardCounts }>()
  for (const batch of visibleBatches.value) {
    const key = dayKey(batch.receivedAt), previous = groups.get(key)
    groups.set(key, { date: batch.receivedAt, counts: totalCounts([previous?.counts ?? emptyCounts(), batch.counts]) })
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => ({ id, label: formatDate(value.date, true), counts: value.counts }))
})
const chartMaximum = computed(() => Math.max(1, ...chartGroups.value.map(group => group.counts.receivedNotes)))
const attentionBatches = computed(() => visibleBatches.value.filter(batch => batch.counts.pendingItems + batch.counts.divergentItems + batch.counts.reviewNotes > 0))
const recentBatches = computed(() => visibleBatches.value.slice(0, 5))

function companyLabel(batch: DashboardBatchSummary): string {
  return selectedCompany.value ? companyNames.value.get(selectedCompany.value) ?? 'Empresa' : batch.companyName ?? 'Sem empresa associada'
}
function batchState(batch: DashboardBatchSummary): string {
  if (batch.counts.reviewNotes) return 'Revisão documental'
  if (batch.counts.pendingItems) return 'A conferir'
  if (batch.counts.divergentItems) return 'Divergência'
  if (batch.counts.calculatedNotes) return 'Calculado'
  if (batch.counts.blockedNotes) return 'Fora dos totais'
  if (batch.counts.excludedNotes) return 'Sem CFOP elegível'
  return batch.totalPendencies ? 'Diagnósticos de importação' : 'Sem notas para calcular'
}
function batchNeedsAttention(batch: DashboardBatchSummary): boolean {
  return batch.counts.pendingItems + batch.counts.divergentItems + batch.counts.reviewNotes > 0 || (!batch.counts.receivedNotes && batch.totalPendencies > 0)
}
function showAttention(): void {
  document.getElementById('dashboard-attention')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
function openChartGroup(id: string): void {
  if (chartMode.value === 'company' && id) selectedCompany.value = selectedCompany.value === id ? '' : id
}
function openBatch(batch: DashboardBatchSummary): void {
  void router.push({ path: `/lotes/${batch.id}`, query: batch.counts.pendingItems || batch.counts.divergentItems ? { painel: 'pending' } : {} })
}
async function load(): Promise<void> {
  loading.value = true; error.value = ''
  try {
    await Promise.all([batchesStore.refreshBatches(), workspaceStore.refreshWorkspace()])
    const batchId = latestBatch.value?.id
    if (batchId) {
      latestDetail.value = await window.desktopApi.getBatchDetail(batchId).catch(() => undefined)
    } else {
      latestDetail.value = undefined
    }
    loadedAt.value = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())
    if (selectedCompany.value && !workspace.value.companies.some(company => company.id === selectedCompany.value)) selectedCompany.value = ''
  } catch (cause) { error.value = cause instanceof Error ? cause.message : RendererErrorMessage.DASHBOARD_LOAD }
  finally { loading.value = false }
}
onMounted(load)
</script>

<template>
  <section class="dashboard" :aria-busy="loading">
    <PavilionWelcome :batch="latestBatch" :detail="latestDetail" @resume="router.push(`/lotes/${$event.id}`)" />
    <header class="dashboard-heading"><div><p class="eyebrow">{{ workspace.organization?.name || 'Meu escritório' }}</p><h2>Movimentação do escritório</h2></div><div class="refresh-tools"><small v-if="loadedAt">Atualizado às {{ loadedAt }}</small><button class="refresh-button" type="button" :disabled="loading" @click="load"><AppIcon name="refresh" />{{ loading ? 'Carregando…' : 'Atualizar' }}</button></div></header>
    <p v-if="error" class="form-error" role="alert">{{ error }} <button type="button" class="text-action" :disabled="loading" @click="load">Tentar novamente</button></p>
    <div class="dashboard-filters">
      <PavilionSelect v-model="selectedCompany" label="Empresa" icon="companies" :options="companyOptions" />
      <PavilionSelect v-model="selectedPeriod" label="Período de importação" icon="calendar" :options="periodOptions" />
      <RouterLink class="company-shortcut" to="/empresas">
        <span class="company-shortcut-icon"><AppIcon name="companies" /></span>
        <span>Gerenciar empresas</span>
      </RouterLink>
    </div>
    <p v-if="loading && !loadedAt" class="dashboard-empty" role="status">Carregando notas e cálculos salvos…</p>
    <template v-else-if="loadedAt">
      <div class="dashboard-stats" aria-live="polite" aria-atomic="true">
        <div>
          <span class="metric-icon"><AppIcon name="archive" /></span>
          <div><span>Notas recebidas</span><strong>{{ totals.receivedNotes.toLocaleString('pt-BR') }}</strong><small>{{ visibleBatches.length }} lote(s) no período</small></div>
        </div>
        <div>
          <span class="metric-icon"><AppIcon name="document-check" /></span>
          <div><span>Notas calculadas</span><strong>{{ totals.calculatedNotes.toLocaleString('pt-BR') }}</strong><small>Com resultado salvo</small></div>
        </div>
        <div>
          <span class="metric-icon"><AppIcon name="search" /></span>
          <div><span>Itens a conferir</span><strong>{{ attentionCount.toLocaleString('pt-BR') }}</strong><small>{{ totals.pendingItems }} pendente(s) · {{ totals.divergentItems }} divergente(s)</small></div>
        </div>
      </div>
      <section class="analysis-grid" aria-label="Análise das notas">
        <div class="column-chart">
          <header class="chart-header">
            <div><h3>Recebimento e cálculo</h3><p>Quantidade de notas importadas</p></div>
            <div class="chart-tabs" role="group" aria-label="Agrupar gráfico">
              <button type="button" :aria-pressed="chartMode === 'company'" @click="chartMode = 'company'">Por empresa</button>
              <button type="button" :aria-pressed="chartMode === 'date'" @click="chartMode = 'date'">Por data</button>
            </div>
          </header>
          <div class="chart-legend">
            <span><i class="legend-dot received"></i>Recebidas</span><span><i class="legend-dot calculated"></i>Calculadas</span>
          </div>
          <p v-if="!chartGroups.length" class="chart-empty">{{ batches.length ? 'Nenhuma nota neste recorte. Escolha outra empresa ou período.' : 'Importe seu primeiro lote para acompanhar os cálculos aqui.' }}</p>
          <template v-else>
            <div class="chart-scroll" role="region" aria-label="Comparação de notas recebidas e calculadas" tabindex="0">
              <div class="paired-bars" :style="{ minWidth: chartGroups.length * 106 + 'px' }">
                <component
                  :is="chartMode === 'company' && group.id ? 'button' : 'div'"
                  v-for="group in chartGroups" :key="group.id"
                  :type="chartMode === 'company' && group.id ? 'button' : undefined"
                  :role="chartMode === 'company' && group.id ? undefined : 'img'"
                  :aria-pressed="chartMode === 'company' && group.id ? selectedCompany === group.id : undefined"
                  :aria-label="group.label + ', ' + group.counts.receivedNotes + ' notas recebidas e ' + group.counts.calculatedNotes + ' calculadas'"
                  class="bar-group" @click="openChartGroup(group.id)"
                >
                  <span class="bar-pair" aria-hidden="true">
                    <span class="bar-unit">
                      <span class="bar-value">{{ group.counts.receivedNotes.toLocaleString('pt-BR') }}</span>
                      <span class="bar-fill received" :style="{ height: group.counts.receivedNotes / chartMaximum * 70 + '%' }"></span>
                    </span>
                    <span class="bar-unit">
                      <span class="bar-value">{{ group.counts.calculatedNotes.toLocaleString('pt-BR') }}</span>
                      <span class="bar-fill calculated" :style="{ height: group.counts.calculatedNotes / chartMaximum * 70 + '%' }"></span>
                    </span>
                  </span>
                  <span class="bar-label" :title="group.label">{{ group.label }}</span>
                </component>
              </div>
            </div>
            <p class="plot-axis">{{ chartMode === 'company' ? 'Selecione uma empresa no gráfico para filtrar.' : 'Agrupado pela data de importação.' }}</p>
          </template>
        </div>
        <aside class="progress-panel">
          <h3>Andamento do cálculo</h3>
          <p>{{ totals.calculatedNotes.toLocaleString('pt-BR') }} de {{ totals.receivedNotes.toLocaleString('pt-BR') }} notas com resultado</p>
          <p class="completion"><strong>{{ calculatedPercent }}%</strong> calculadas</p>
          <div class="progress-track" aria-hidden="true">
            <span v-for="status in noteStatuses" :key="status.key" :class="status.key" :style="{ flexBasis: status.count / (totals.receivedNotes || 1) * 100 + '%' }"></span>
          </div>
          <dl class="progress-legend">
            <div v-for="status in noteStatuses" :key="status.key">
              <dt><i class="legend-dot" :class="status.key"></i>{{ status.label }}</dt><dd>{{ status.count.toLocaleString('pt-BR') }}</dd>
            </div>
          </dl>
          <button v-if="attentionBatches.length" class="text-action" type="button" @click="showAttention">Ver o que falta conferir</button>
        </aside>
      </section>
      <section v-if="attentionBatches.length" id="dashboard-attention" class="dashboard-panel attention-panel"><header class="panel-header"><div><h3>O que falta conferir</h3><p>Abra o lote para revisar os itens ou a documentação.</p></div></header><div class="attention-list"><button v-for="batch in attentionBatches.slice(0, 3)" :key="batch.id" type="button" @click="openBatch(batch)"><span><strong>{{ batch.originalName || 'Lote sem nome' }}</strong><small>{{ companyLabel(batch) }}</small></span><span>{{ batch.counts.pendingItems }} pendente(s) · {{ batch.counts.divergentItems }} divergente(s)<template v-if="batch.counts.reviewNotes"> · {{ batch.counts.reviewNotes }} nota(s) em revisão</template></span><b>Conferir lote</b></button></div><RouterLink v-if="attentionBatches.length > 3" class="attention-more" to="/lotes">Ver todos os lotes no histórico</RouterLink></section>
      <section class="dashboard-panel recent-panel"><header class="panel-header"><div><h3>Últimos lotes</h3><p>Resultados e conferências em andamento</p></div><RouterLink class="text-action" to="/lotes">Ver histórico</RouterLink></header><div v-if="!recentBatches.length" class="dashboard-empty"><p>{{ batches.length ? 'Nenhum lote corresponde aos filtros selecionados.' : 'Seu histórico começa na primeira importação.' }}</p><RouterLink class="text-action" to="/lotes/novo">Importar notas</RouterLink></div><div v-for="batch in recentBatches" :key="batch.id" class="recent-row"><div class="batch-name"><strong>{{ batch.originalName || 'Lote sem nome' }}</strong><small>{{ formatDate(batch.receivedAt) }} · {{ batch.counts.receivedNotes }} nota(s)</small></div><div class="batch-company"><strong>{{ companyLabel(batch) }}</strong><small>{{ batch.counts.calculatedNotes }} calculada(s)<template v-if="batch.environmentCode"> · {{ batch.environmentCode === '2' ? 'Homologação' : 'Produção' }}</template></small></div><span class="batch-state" :class="{ attention: batchNeedsAttention(batch) }">{{ batchState(batch) }}</span><button type="button" class="text-action" @click="openBatch(batch)">{{ batchNeedsAttention(batch) ? 'Conferir' : 'Ver lote' }}</button></div><footer v-if="recentBatches.length"><RouterLink class="text-action" to="/lotes">Consultar todas as importações</RouterLink></footer></section>
      <p class="dashboard-note"><AppIcon name="info" /><span>{{ totals.excludedNotes }} nota(s) sem itens com CFOP elegível ficaram fora do cálculo. Uma nota é contada como calculada quando todos os seus itens com CFOP válido não iniciado em 6 têm resultado salvo. Divergências são contadas por item e podem existir em notas já calculadas.</span></p>
    </template>
  </section>
</template>

<style scoped>
.dashboard { max-width: 1180px; margin: 0 auto; }
.dashboard-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 28px 0 16px; }
.dashboard-heading h2 { margin: 7px 0 0; font-size: 26px; letter-spacing: -.04em; line-height: 1.2; color: #17233a; }
.refresh-tools { display: flex; align-items: center; gap: 12px; color: #6a788d; }
.refresh-tools small { font-size: 11px; }
.refresh-button { display: inline-flex; gap: 7px; align-items: center; border: 1px solid #dfe6f1; border-radius: 8px; background: white; color: #4b5d7d; padding: 8px 10px; cursor: pointer; font-size: 12px; }
.dashboard-filters { display: grid; grid-template-columns: minmax(0,1.2fr) minmax(0,.8fr) auto; gap: 14px; align-items: end; margin: 22px 0; }
.company-shortcut { display: inline-flex; align-items: center; gap: 8px; min-height: 45px; padding: 5px 10px 5px 7px; border: 1px solid #ccd8eb; border-radius: 10px; background: #fff; color: #283f70; text-decoration: none; font-size: 12px; font-weight: 650; white-space: nowrap; }
.company-shortcut-icon { display: grid; place-items: center; width: 29px; height: 29px; border-radius: 7px; background: #eaf0fb; color: #3e56bc; }
.company-shortcut-icon .app-icon { width: 15px; height: 15px; }
.company-shortcut:hover { border-color: #899fd7; background: #f6f8ff; color: #2949ab; }
.company-shortcut:active { background: #eaf0fb; }
.company-shortcut:focus-visible { outline: 2px solid #536edc; outline-offset: 2px; }
.dashboard-stats { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; margin-bottom: 18px; }
.dashboard-stats > div { display: flex; align-items: center; gap: 11px; min-width: 0; padding: 14px; border: 1px solid #dce5f2; border-radius: 14px; background: white; box-shadow: 0 4px 12px #243e6a09; }
.dashboard-stats .metric-icon { display: grid; place-items: center; flex: 0 0 32px; height: 32px; border-radius: 8px; background: #263e73; color: #f7faff; }
.dashboard-stats span, .dashboard-stats small { display: block; color: #536682; font-size: 12px; }
.dashboard-stats strong { display: block; color: #233658; font-size: 28px; line-height: 1.12; letter-spacing: -.04em; margin: 3px 0 4px; font-variant-numeric: tabular-nums; }
.dashboard-stats small { font-size: 11px; }
.dashboard-panel { background: white; border: 1px solid #e1e7f0; border-radius: 16px; overflow: hidden; margin-bottom: 19px; box-shadow: 0 5px 18px #233a6205; }
.panel-header { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 20px; }
.panel-header h3 { margin: 0; color: #243759; font-size: 15px; font-weight: 650; }
.panel-header p { margin: 5px 0 0; font-size: 12px; color: #6a788d; }
.analysis-grid { display: grid; grid-template-columns: minmax(0,1.85fr) minmax(235px,1fr); gap: 14px; margin-bottom: 19px; }
.column-chart, .progress-panel { padding: 17px; min-width: 0; border: 1px solid #dce5f2; border-radius: 15px; box-shadow: 0 5px 16px #172d5b0d; }
.column-chart { background: linear-gradient(125deg,#142745,#243c76); border-color: #385183; color: #f4f7ff; }
.chart-header { display: flex; align-items: start; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.chart-header h3, .progress-panel h3 { margin: 0; font-size: 15px; font-weight: 700; }
.chart-header p, .progress-panel p { margin: 4px 0 0; font-size: 12px; }
.chart-header p, .chart-legend, .plot-axis { color: #d5e1ff; }
.chart-tabs { display: flex; padding: 3px; gap: 2px; border-radius: 9px; background: #d0e0ff26; }
.chart-tabs button { padding: 6px 8px; font-size: 11px; font-weight: 650; border: 0; border-radius: 6px; color: #e9f0ff; background: transparent; cursor: pointer; }
.chart-tabs button[aria-pressed="true"] { color: #284173; background: white; }
.chart-tabs button:focus-visible, .chart-scroll:focus-visible, .bar-group:focus-visible { outline: 2px solid #bbd1ff; outline-offset: -2px; }
.chart-legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 11px; margin: 14px 0 10px; }
.chart-legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; }
.received { --series-color: #b5c9f8; }
.calculated { --series-color: #4a62de; }
.pending { --series-color: #e1ab63; }
.excluded { --series-color: #b5c3da; }
.blocked { --series-color: #e5eaf4; }
.legend-dot, .progress-track span { background: var(--series-color); }
.column-chart .legend-dot.calculated { background: #8097fa; }
.chart-scroll { overflow-x: auto; scrollbar-color: #9eafe1 #1e3462; }
.paired-bars { display: flex; gap: 12px; padding: 0 5px; background: repeating-linear-gradient(to bottom,#d7e4ff2b 0 1px,transparent 1px 34px) top / 100% 137px no-repeat; }
.bar-group { min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: center; color: #edf3ff; border: 0; border-radius: 6px; background: transparent; padding: 0 4px 5px; }
button.bar-group { cursor: pointer; }
button.bar-group:hover, button.bar-group[aria-pressed="true"] { background: #adc4ff24; }
.bar-pair { display: flex; align-items: end; justify-content: center; gap: 6px; width: 100%; height: 137px; border-bottom: 1px solid #ccddff4f; }
.bar-unit { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: end; gap: 4px; width: 30%; max-width: 51px; }
.bar-value { font-size: 11px; font-weight: 650; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bar-fill { width: 100%; border-radius: 7px 7px 0 0; transform-origin: bottom; animation: bar-arrival .35s ease-out both; }
.bar-fill.received { background: linear-gradient(#a9c1f4,#d4e0fa); }
.bar-fill.calculated { background: linear-gradient(#8198fb,#4a62de); }
@keyframes bar-arrival { from { transform: scaleY(.06); } to { transform: scaleY(1); } }
.bar-label { font-size: 11px; margin-top: 7px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plot-axis { font-size: 11px; margin: 9px 0 0; }
.progress-panel { background: #fff; color: #233658; }
.progress-panel p { color: #536682; }
.progress-panel .completion { margin: 17px 0 8px; }
.completion strong { color: #182a4a; font-size: 29px; letter-spacing: -.05em; line-height: 1; font-variant-numeric: tabular-nums; }
.progress-track { height: 11px; display: flex; border-radius: 8px; overflow: hidden; background: #ecf0f7; }
.progress-track span { flex-shrink: 0; }
.progress-legend { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 6px; margin: 12px 0; }
.progress-legend > div { display: flex; flex-direction: column-reverse; justify-content: start; gap: 5px; border-radius: 8px; background: #eef3fd; padding: 9px 3px; text-align: center; }
.progress-legend dt { color: #4e6181; font-size: 10px; line-height: 1.25; }
.progress-legend .legend-dot { display: block; margin: 0 auto 5px; }
.progress-legend dd { margin: 0; color: #263c61; font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
.text-action { display: inline; border: 0; padding: 0; color: #455fdb; background: transparent; text-decoration: none; font-size: 12px; cursor: pointer; font-weight: 550; }
.text-action:hover { text-decoration: underline; }
.recent-row { display: grid; grid-template-columns: minmax(0,1.4fr) minmax(0,1fr) minmax(100px,auto) auto; gap: 15px; align-items: center; padding: 17px 20px; border-top: 1px solid #e8edf4; }
.recent-row strong { display: block; font-size: 13px; font-weight: 550; color: #2b3c59; overflow-wrap: anywhere; }
.recent-row small { display: block; color: #6a788d; font-size: 11px; margin-top: 6px; overflow-wrap: anywhere; }
.recent-row > button { text-align: right; }
.batch-state { color: #23745c; background: #eaf6f0; font-size: 11px; padding: 5px 7px; border-radius: 5px; width: fit-content; }
.batch-state.attention { color: #8b5b17; background: #fff4df; }
.recent-panel footer { border-top: 1px solid #e8edf4; padding: 15px 20px; }
.dashboard-note { display: flex; gap: 8px; align-items: start; color: #76849a; font-size: 11px; line-height: 1.7; margin: 24px 0 0; }
.dashboard-note .app-icon { width: 15px; height: 15px; margin-top: 2px; }
.dashboard-empty, .chart-empty { padding: 25px 20px; color: #6a788d; font-size: 13px; line-height: 1.6; }
.chart-empty { min-height: 154px; display: grid; place-items: center; color: #d5e1ff; text-align: center; margin: 0; }
.attention-panel { scroll-margin-top: 20px; }
.attention-list button { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr) auto; gap: 16px; align-items: center; width: 100%; border: 0; border-top: 1px solid #e8edf4; background: white; padding: 15px 20px; text-align: left; color: #6a788d; font-size: 12px; cursor: pointer; }
.attention-list button:hover { background: #f7f9ff; }
.attention-list strong, .attention-list small { display: block; overflow-wrap: anywhere; }
.attention-list strong { color: #2b3c59; font-size: 13px; font-weight: 550; }
.attention-list small { margin-top: 5px; font-size: 11px; }
.attention-list b { color: #455fdb; font-size: 12px; font-weight: 550; }
.attention-more { display: block; padding: 14px 20px; color: #455fdb; font-size: 12px; border-top: 1px solid #e8edf4; text-decoration: none; }
@media (max-width: 1150px) {
  .dashboard-filters { grid-template-columns: minmax(0,1fr) minmax(0,1fr); }
  .company-shortcut { grid-column: 1 / -1; justify-self: end; }
  .recent-row { grid-template-columns: minmax(0,1fr) minmax(0,1fr) auto; }
  .batch-state { grid-column: 1 / 3; grid-row: 2; }
  .recent-row > button { grid-column: 3; grid-row: 1 / 3; }
}
@media (max-width: 920px) {
  .analysis-grid { grid-template-columns: minmax(0,1fr); }
}
@media (max-width: 650px) {
  .dashboard-heading, .refresh-tools { flex-wrap: wrap; }
  .dashboard-filters { grid-template-columns: 1fr; }
  .company-shortcut { grid-column: auto; justify-self: start; }
  .dashboard-stats { gap: 6px; }
  .dashboard-stats > div { padding: 10px 8px; }
  .dashboard-stats .metric-icon { display: none; }
  .dashboard-stats strong { font-size: 26px; }
  .dashboard-stats span, .dashboard-stats small { font-size: 11px; }
  .panel-header { flex-wrap: wrap; }
  .attention-list button { grid-template-columns: 1fr; gap: 9px; }
  .recent-row { grid-template-columns: minmax(0,1fr) auto; }
  .batch-company { grid-column: 1; }
  .batch-state { grid-column: 1; grid-row: 3; }
  .recent-row > button { grid-column: 2; grid-row: 1 / 4; }
}
@media (prefers-reduced-motion: reduce) {
  .bar-fill { animation: none; }
}
</style>
