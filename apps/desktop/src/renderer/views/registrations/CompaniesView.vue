<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import type { CompanySummary, DashboardBatchSummary, DashboardCounts } from '@motor/contracts'
import AppIcon from '../../components/ui/AppIcon.vue'
import PavilionSelect from '../../components/ui/PavilionSelect.vue'
import { RendererErrorMessage } from '../../concerns/ipc/error-messages'
import { useBatchesStore } from '../../stores/batches'
import { useWorkspaceStore } from '../../stores/workspace'

const route = useRoute()
const router = useRouter()
const workspaceStore = useWorkspaceStore()
const { workspace } = storeToRefs(workspaceStore)
const batchesStore = useBatchesStore()
const { batches } = storeToRefs(batchesStore)
const loading = ref(true)
const activityReady = ref(false)
const loadError = ref('')
const activityError = ref('')
const formError = ref('')
const success = ref('')
const revisionConflict = ref(false)
const saving = ref(false)
const search = ref('')
const statusFilter = ref('all')
const stateFilter = ref('')
const previewCompanyId = ref('')
const legalName = ref('')
const tradeName = ref('')
const cnpj = ref('')
const state = ref('')
const editingRevision = ref(0)
const officeName = ref('')
const officeRevision = ref(0)
const legalInput = ref<HTMLInputElement | null>(null)
const officeInput = ref<HTMLInputElement | null>(null)
const lotsSection = ref<HTMLElement | null>(null)
const states = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

function message(cause: unknown, fallback: string): string { return cause instanceof Error ? cause.message : fallback }
function searchText(value: string): string { return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR') }
function displayName(company: CompanySummary): string { return company.tradeName || company.legalName }
function initials(company: CompanySummary): string { return displayName(company).trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase('pt-BR') }
function formatCnpj(value: string): string { return value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') }
function dateTime(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date) : 'Data não informada'
}
function emptyCounts(): DashboardCounts { return { receivedNotes: 0, calculatedNotes: 0, pendingNotes: 0, excludedNotes: 0, blockedNotes: 0, reviewNotes: 0, pendingItems: 0, divergentItems: 0 } }
const activity = computed(() => {
  const result = new Map<string, { counts: DashboardCounts; batches: DashboardBatchSummary[] }>()
  for (const batch of batches.value) for (const company of batch.companies) {
    if (!company.companyId) continue
    let row = result.get(company.companyId)
    if (!row) { row = { counts: emptyCounts(), batches: [] }; result.set(company.companyId, row) }
    for (const field of Object.keys(row.counts) as (keyof DashboardCounts)[]) row.counts[field] += company[field]
    row.batches.push(batch)
  }
  return result
})
function companyActivity(id: string) { return activity.value.get(id) ?? { counts: emptyCounts(), batches: [] as DashboardBatchSummary[] } }
function attentionItems(id: string): number { const counts = companyActivity(id).counts; return counts.pendingItems + counts.divergentItems }
function hasAttention(id: string): boolean { return attentionItems(id) + companyActivity(id).counts.reviewNotes > 0 }
function count(value: number): string { return activityReady.value ? value.toLocaleString('pt-BR') : '—' }
const activeCount = computed(() => workspace.value.companies.filter(company => company.active).length)
const attentionCompanies = computed(() => workspace.value.companies.filter(company => hasAttention(company.id)).length)
const stateOptions = computed(() => [
  { value: '', label: 'Todos os estados' },
  ...[...new Set(workspace.value.companies.map(company => company.state))].sort().map(state => ({ value: state, label: state })),
])
const statusOptions = [
  { value: 'all', label: 'Todas as situações' },
  { value: 'active', label: 'Ativas' },
  { value: 'attention', label: 'A conferir' },
  { value: 'inactive', label: 'Inativas' },
]
const hasFilters = computed(() => Boolean(search.value || stateFilter.value || statusFilter.value !== 'all'))
const metrics = computed(() => [
  { value: 'active', label: 'Empresas ativas', icon: 'companies', count: activeCount.value },
  { value: 'attention', label: 'A conferir', icon: 'search', count: activityReady.value ? attentionCompanies.value : undefined },
  { value: 'inactive', label: 'Empresas inativas', icon: 'archive', count: workspace.value.companies.length - activeCount.value },
])
function clearFilters(): void { search.value = ''; statusFilter.value = 'all'; stateFilter.value = '' }
const visibleCompanies = computed(() => {
  const query = searchText(search.value.trim())
  const numeric = /^[\d.\/\-\s]+$/.test(query) ? query.replace(/\D/g, '') : ''
  return workspace.value.companies.filter(company => {
    const matchesName = [company.legalName, company.tradeName, company.cnpj].some(value => value && searchText(value).includes(query))
    const matchesCnpj = numeric.length > 0 && company.cnpj.replace(/\D/g, '').includes(numeric)
    const matchesStatus = statusFilter.value === 'all'
      || (statusFilter.value === 'attention' ? hasAttention(company.id) : company.active === (statusFilter.value === 'active'))
    return (!query || matchesName || matchesCnpj) && matchesStatus && (!stateFilter.value || company.state === stateFilter.value)
  }).slice().sort((a, b) => Number(b.active) - Number(a.active) || displayName(a).localeCompare(displayName(b), 'pt-BR'))
})
const previewCompany = computed(() => visibleCompanies.value.find(company => company.id === previewCompanyId.value) ?? visibleCompanies.value[0])
const previewActivity = computed(() => previewCompany.value ? companyActivity(previewCompany.value.id) : undefined)
const selectedCompany = computed(() => workspace.value.companies.find(company => company.id === route.query.companyId))
const screen = computed(() => {
  if (route.query.view === 'create') return 'create'
  if (route.query.view === 'office') return 'office'
  if (route.query.companyId && !selectedCompany.value) return loading.value ? 'loading' : 'missing'
  if (selectedCompany.value) return route.query.view === 'edit' ? 'edit' : 'company'
  return 'cards'
})
const selectedActivity = computed(() => companyActivity(selectedCompany.value?.id ?? ''))
const selectedPercent = computed(() => selectedActivity.value.counts.receivedNotes ? Math.round(selectedActivity.value.counts.calculatedNotes / selectedActivity.value.counts.receivedNotes * 100) : 0)
const pageTitle = computed(() => ({ cards: 'Empresas', create: 'Cadastrar empresa', edit: 'Editar empresa', office: 'Escritório responsável', missing: 'Empresa não encontrada', loading: 'Empresas', company: selectedCompany.value ? displayName(selectedCompany.value) : 'Empresa' })[screen.value])

async function load(): Promise<void> {
  loading.value = true; loadError.value = ''; activityError.value = ''
  const [savedWorkspace, savedBatches] = await Promise.allSettled([workspaceStore.refreshWorkspace(), batchesStore.refreshBatches()])
  if (savedWorkspace.status === 'rejected') loadError.value = message(savedWorkspace.reason, RendererErrorMessage.REGISTRATIONS_LOAD)
  if (savedBatches.status === 'fulfilled') activityReady.value = true
  else { activityReady.value = false; activityError.value = message(savedBatches.reason, 'Não foi possível consultar o histórico das empresas.') }
  loading.value = false
}
async function prepareForm(): Promise<void> {
  formError.value = ''; revisionConflict.value = false
  if (screen.value === 'edit' && selectedCompany.value) {
    const company = selectedCompany.value
    legalName.value = company.legalName; tradeName.value = company.tradeName ?? ''; cnpj.value = company.cnpj; state.value = company.state; editingRevision.value = company.revision
  } else if (screen.value === 'create') { legalName.value = ''; tradeName.value = ''; cnpj.value = ''; state.value = '' }
  else if (screen.value === 'office') { officeName.value = workspace.value.organization?.name ?? ''; officeRevision.value = workspace.value.organization?.revision ?? 1 }
  await nextTick()
  if (screen.value === 'create' || screen.value === 'edit') legalInput.value?.focus()
  if (screen.value === 'office') officeInput.value?.focus()
  if (screen.value === 'company' && route.query.aba === 'lotes') lotsSection.value?.scrollIntoView({ block: 'start' })
}
async function navigate(query: Record<string, string> = {}): Promise<void> { if (!saving.value) { success.value = ''; await router.push({ path: '/empresas', query }) } }
async function openCompany(company: CompanySummary, tab?: string): Promise<void> { await navigate({ companyId: company.id, ...(tab ? { aba: tab } : {}) }) }
async function reloadConflict(): Promise<void> { await load(); if (!loadError.value) await prepareForm() }
async function saveCompany(): Promise<void> {
  if (saving.value) return
  formError.value = ''; success.value = ''; revisionConflict.value = false
  if (!legalName.value.trim()) { formError.value = 'Informe a razão social da empresa.'; legalInput.value?.focus(); return }
  const editing = screen.value === 'edit', company = selectedCompany.value
  if (!editing && cnpj.value.replace(/\D/g, '').length !== 14) { formError.value = 'Informe os 14 dígitos do CNPJ.'; return }
  if (editing && !company) return
  saving.value = true
  let saved: CompanySummary
  try {
    saved = editing && company ? await workspaceStore.updateCompany({ id: company.id, expectedRevision: editingRevision.value, legalName: legalName.value.trim(), tradeName: tradeName.value.trim(), state: state.value })
      : await workspaceStore.createCompany({ legalName: legalName.value.trim(), ...(tradeName.value.trim() ? { tradeName: tradeName.value.trim() } : {}), cnpj: cnpj.value, state: state.value })
  } catch (cause) { formError.value = message(cause, editing ? RendererErrorMessage.OPERATION_FAILED : RendererErrorMessage.COMPANY_CREATE); revisionConflict.value = formError.value.includes('Recarregue os dados'); return }
  finally { saving.value = false }
  await router.push({ path: '/empresas', query: { companyId: saved.id } })
  await load()
  success.value = editing ? 'Cadastro atualizado.' : `${saved.legalName} foi cadastrada.`
}
async function saveOffice(): Promise<void> {
  if (saving.value) return
  saving.value = true; formError.value = ''; success.value = ''; revisionConflict.value = false
  try {
    await workspaceStore.renameOrganization({ name: officeName.value.trim(), expectedRevision: officeRevision.value })
  } catch (cause) { formError.value = message(cause, RendererErrorMessage.OFFICE_UPDATE); revisionConflict.value = formError.value.includes('Recarregue os dados'); return }
  finally { saving.value = false }
  await router.push('/empresas'); await load(); success.value = 'Nome do escritório atualizado.'
}
async function changeCompanyStatus(company: CompanySummary): Promise<void> {
  if (saving.value) return
  saving.value = true; formError.value = ''; success.value = ''; revisionConflict.value = false
  try {
    const input = { id: company.id, expectedRevision: company.revision }
    const saved = await workspaceStore.setCompanyActive(input, !company.active)
    success.value = saved.active ? 'Empresa reativada para novas importações.' : 'Empresa inativada. O histórico foi preservado.'
  } catch (cause) { formError.value = message(cause, RendererErrorMessage.OPERATION_FAILED); revisionConflict.value = formError.value.includes('Recarregue os dados') }
  finally { saving.value = false }
  if (!formError.value) await load()
}
function cardStatus(company: CompanySummary): string {
  if (!activityReady.value) return 'Histórico indisponível no momento.'
  if (!company.active) return 'Histórico disponível. Fora das novas importações.'
  const row = companyActivity(company.id), counts = row.counts
  if (!row.batches.length) return 'Nenhum lote importado para esta empresa.'
  if (hasAttention(company.id)) return `${counts.pendingItems} item(ns) pendente(s) · ${counts.divergentItems} divergente(s)${counts.reviewNotes ? ` · ${counts.reviewNotes} nota(s) em revisão` : ''}`
  if (counts.blockedNotes) return `${counts.blockedNotes} nota(s) fora dos totais pela política documental.`
  return 'Sem itens de cálculo pendentes nos lotes importados.'
}
function batchCounts(batch: DashboardBatchSummary) { return batch.companies.find(company => company.companyId === selectedCompany.value?.id) ?? emptyCounts() }
function batchRoute(batch: DashboardBatchSummary) {
  const counts = batchCounts(batch)
  return { path: `/lotes/${batch.id}`, query: counts.pendingItems + counts.divergentItems > 0 ? { painel: 'pending' } : {} }
}
watch([() => route.query.view, () => route.query.companyId, () => route.query.aba], prepareForm)
onMounted(async () => { await load(); await prepareForm() })
</script>

<template>
  <section class="companies-view" :aria-busy="loading">
    <header class="cmp-heading">
      <div><p class="eyebrow">{{ workspace.organization?.name || 'Meu escritório' }}</p><h2>{{ pageTitle }}</h2></div>
      <div class="cmp-heading-actions">
        <button v-if="screen === 'cards' || screen === 'company'" class="cmp-button" type="button" :disabled="loading || saving" @click="load"><AppIcon name="refresh" />Atualizar</button>
        <button v-if="screen === 'cards'" class="cmp-button" type="button" :disabled="saving" @click="navigate({ view: 'office' })"><AppIcon name="briefcase" />Escritório</button>
        <button v-if="screen === 'cards'" class="cmp-button cmp-primary" type="button" :disabled="saving" @click="navigate({ view: 'create' })"><AppIcon name="plus" />Cadastrar empresa</button>
        <button v-if="screen === 'company' && selectedCompany" class="cmp-button" type="button" :disabled="saving" @click="navigate({ companyId: selectedCompany.id, view: 'edit' })"><AppIcon name="pencil" />Editar cadastro</button>
      </div>
    </header>

    <p v-if="loadError" class="form-error notice" role="alert">{{ loadError }} <button class="cmp-link" type="button" :disabled="loading" @click="load">Recarregar dados</button></p>
    <p v-if="activityError" class="cmp-warning" role="status">Os cadastros continuam disponíveis, mas os resumos dos lotes não puderam ser atualizados. <button class="cmp-link" type="button" :disabled="loading" @click="load">Tentar novamente</button></p>
    <p v-if="success" class="form-success notice" role="status">{{ success }}</p>
    <p v-if="formError" class="form-error notice" role="alert">{{ formError }} <button v-if="revisionConflict" class="cmp-link" type="button" :disabled="loading || saving" @click="reloadConflict">Recarregar cadastro</button></p>

    <template v-if="screen === 'cards'">
      <div class="cmp-summary" role="group" aria-label="Filtrar a carteira por situação">
        <button v-for="metric in metrics" :key="metric.value" type="button" :disabled="metric.count === undefined" :aria-pressed="statusFilter === metric.value" @click="statusFilter = statusFilter === metric.value ? 'all' : metric.value">
          <span class="cmp-icon"><AppIcon :name="metric.icon" /></span>
          <span><strong>{{ (loading && !workspace.organization) || metric.count === undefined ? '—' : metric.count.toLocaleString('pt-BR') }}</strong><small>{{ metric.label }}</small></span>
        </button>
      </div>
      <div class="cmp-filters">
        <label class="cmp-field"><span>Busca</span><span class="cmp-search"><AppIcon name="search" /><input v-model="search" type="search" placeholder="Nome, razão social ou CNPJ" /></span></label>
        <PavilionSelect v-model="statusFilter" label="Situação" icon="settings" :options="statusOptions" hide-indicator />
        <PavilionSelect v-model="stateFilter" label="Estado" icon="companies" :options="stateOptions" hide-indicator />
        <button class="cmp-button" type="button" :disabled="!hasFilters" @click="clearFilters">Limpar filtros</button>
      </div>
      <header class="cmp-results-heading">
        <div><h3>Carteira de empresas</h3><p>Selecione uma empresa para consultar o cadastro e os lotes.</p></div>
        <span role="status">{{ visibleCompanies.length }} {{ visibleCompanies.length === 1 ? 'empresa' : 'empresas' }}</span>
      </header>
      <p v-if="loading && !workspace.organization" class="cmp-empty" role="status">Carregando empresas…</p>
      <div v-else-if="!previewCompany || !previewActivity" class="cmp-panel cmp-empty">
        <p>{{ workspace.companies.length ? 'Nenhuma empresa corresponde aos filtros selecionados.' : 'Cadastre a primeira empresa para organizar suas notas pelo CNPJ.' }}</p>
        <button v-if="workspace.companies.length" class="cmp-button" type="button" @click="clearFilters">Limpar filtros</button>
        <button v-else class="cmp-button cmp-primary" type="button" @click="navigate({ view: 'create' })">Cadastrar empresa</button>
      </div>
      <div v-else class="cmp-desk">
        <section class="cmp-queue" aria-label="Empresas da carteira">
          <button v-for="company in visibleCompanies" :key="company.id" class="cmp-entry" type="button" :aria-pressed="company.id === previewCompany.id" @click="previewCompanyId = company.id">
            <span class="cmp-avatar" :class="{ inactive: !company.active }" aria-hidden="true">{{ initials(company) }}</span>
            <span class="cmp-entry-name"><strong>{{ displayName(company) }}</strong><small>{{ formatCnpj(company.cnpj) }} · {{ company.state }}</small></span>
            <span class="cmp-entry-status">
              <span class="cmp-badge" :class="{ inactive: !company.active }">{{ company.active ? 'Ativa' : 'Inativa' }}</span>
              <span v-if="activityReady && hasAttention(company.id)" class="cmp-badge warning">A conferir</span>
            </span>
          </button>
        </section>

        <section class="cmp-panel cmp-preview" aria-label="Resumo da empresa selecionada">
          <header class="cmp-panel-heading cmp-navy-heading" aria-live="polite">
            <div>
              <span class="cmp-badge" :class="{ inactive: !previewCompany.active }">{{ previewCompany.active ? 'Ativa' : 'Inativa' }}</span>
              <h3>{{ displayName(previewCompany) }}</h3>
              <p>{{ formatCnpj(previewCompany.cnpj) }} · {{ previewCompany.state }}</p>
            </div>
          </header>
          <div class="cmp-detail-body">
            <dl class="cmp-detail-facts">
              <div><dt>Notas recebidas</dt><dd>{{ count(previewActivity.counts.receivedNotes) }}</dd></div>
              <div><dt>Lotes importados</dt><dd>{{ count(previewActivity.batches.length) }}</dd></div>
              <div><dt>Itens a conferir</dt><dd>{{ count(attentionItems(previewCompany.id)) }}</dd></div>
            </dl>
            <p v-if="previewCompany.tradeName" class="cmp-preview-line"><strong>Razão social</strong> {{ previewCompany.legalName }}</p>
            <p class="cmp-preview-line"><AppIcon :name="hasAttention(previewCompany.id) ? 'search' : 'info'" />{{ cardStatus(previewCompany) }}</p>
            <div v-if="activityReady && previewActivity.batches[0]" class="cmp-preview-recent">
              <span>Último lote importado</span>
              <strong>{{ previewActivity.batches[0].originalName || 'Lote sem nome' }}</strong>
              <small>{{ dateTime(previewActivity.batches[0].receivedAt) }}</small>
            </div>
            <footer class="cmp-preview-actions">
              <button class="cmp-button cmp-primary" type="button" :disabled="saving" @click="openCompany(previewCompany)">Abrir empresa</button>
              <button class="cmp-button" type="button" :disabled="saving" @click="openCompany(previewCompany, 'lotes')">Ver lotes</button>
              <button class="cmp-button" type="button" :disabled="saving" @click="navigate({ companyId: previewCompany.id, view: 'edit' })">Editar cadastro</button>
            </footer>
          </div>
        </section>
      </div>
    </template>

    <template v-else-if="screen === 'create' || screen === 'edit'">
      <button class="cmp-link cmp-back" type="button" :disabled="saving" @click="navigate()">Voltar às empresas</button>
      <section class="cmp-panel"><header class="cmp-panel-heading"><div><h3>{{ screen === 'edit' ? 'Dados cadastrais' : 'Nova empresa' }}</h3><p>O CNPJ conecta o cadastro às notas importadas.</p></div></header>
        <form class="cmp-form" @submit.prevent="saveCompany"><fieldset :disabled="saving">
          <label class="cmp-field"><span>Razão social</span><input ref="legalInput" v-model="legalName" required maxlength="200" autocomplete="organization" placeholder="Razão social da empresa" /></label>
          <label class="cmp-field"><span>Nome fantasia <small>(opcional)</small></span><input v-model="tradeName" maxlength="200" placeholder="Como você identifica esta empresa" /></label>
          <div class="cmp-form-two"><label class="cmp-field"><span>CNPJ</span><input v-model="cnpj" inputmode="numeric" :readonly="screen === 'edit'" placeholder="00.000.000/0000-00" required maxlength="18" /><small>{{ screen === 'edit' ? 'O CNPJ é o vínculo com as notas e não pode ser alterado.' : 'Informe os 14 dígitos do CNPJ.' }}</small></label><label class="cmp-field"><span>UF</span><select v-model="state" required><option value="" disabled>Selecione</option><option v-for="uf in states" :key="uf" :value="uf">{{ uf }}</option></select></label></div>
          <div class="cmp-form-actions"><button class="cmp-button cmp-primary" type="submit">{{ saving ? 'Salvando…' : screen === 'edit' ? 'Salvar alterações' : 'Cadastrar empresa' }}</button><button class="cmp-button" type="button" @click="selectedCompany ? openCompany(selectedCompany) : navigate()">Cancelar</button></div>
        </fieldset></form>
      </section>
    </template>

    <template v-else-if="screen === 'office'">
      <button class="cmp-link cmp-back" type="button" :disabled="saving" @click="navigate()">Voltar às empresas</button>
      <section class="cmp-panel"><header class="cmp-panel-heading"><div><h3>Identificação do escritório</h3><p>Este nome aparece nas telas do seu espaço de trabalho.</p></div></header><form class="cmp-form" @submit.prevent="saveOffice"><fieldset :disabled="saving"><label class="cmp-field"><span>Nome do escritório</span><input ref="officeInput" v-model="officeName" maxlength="160" required /></label><div class="cmp-form-actions"><button class="cmp-button cmp-primary" type="submit">{{ saving ? 'Salvando…' : 'Salvar nome' }}</button><button class="cmp-button" type="button" @click="navigate()">Cancelar</button></div></fieldset></form></section>
    </template>

    <template v-else-if="screen === 'company' && selectedCompany">
      <button class="cmp-link cmp-back" type="button" :disabled="saving" @click="navigate()">Todas as empresas</button>
      <section class="cmp-panel"><header class="cmp-panel-heading cmp-navy-heading"><div><h3>{{ selectedCompany.legalName }}</h3><p>{{ formatCnpj(selectedCompany.cnpj) }} · {{ selectedCompany.state }}</p></div><span class="cmp-badge" :class="{ inactive: !selectedCompany.active }">{{ selectedCompany.active ? 'Ativa' : 'Inativa' }}</span></header><div class="cmp-detail-body"><dl class="cmp-detail-facts"><div><dt>Notas recebidas</dt><dd>{{ count(selectedActivity.counts.receivedNotes) }}</dd></div><div><dt>Lotes importados</dt><dd>{{ count(selectedActivity.batches.length) }}</dd></div><div><dt>Itens a conferir</dt><dd>{{ count(attentionItems(selectedCompany.id)) }}</dd></div></dl><template v-if="activityReady"><div class="cmp-progress-label"><span>Notas calculadas</span><span>{{ selectedActivity.counts.calculatedNotes }} de {{ selectedActivity.counts.receivedNotes }}</span></div><div class="cmp-progress" role="progressbar" aria-label="Percentual de notas calculadas" :aria-valuenow="selectedPercent" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: `${selectedPercent}%` }"></span></div><p class="cmp-note"><AppIcon name="info" /><span>{{ selectedActivity.counts.excludedNotes }} nota(s) sem itens com CFOP elegível · {{ selectedActivity.counts.blockedNotes }} fora dos totais · {{ selectedActivity.counts.reviewNotes }} em revisão documental. Cálculos e pendências referem-se às memórias salvas.</span></p></template></div></section>
      <div class="cmp-detail-grid">
        <section class="cmp-panel"><header class="cmp-panel-heading"><h3>Dados cadastrais</h3></header><dl class="cmp-data-list"><div><dt>Razão social</dt><dd>{{ selectedCompany.legalName }}</dd></div><div><dt>Nome fantasia</dt><dd>{{ selectedCompany.tradeName || 'Não informado' }}</dd></div><div><dt>CNPJ</dt><dd>{{ formatCnpj(selectedCompany.cnpj) }}</dd></div><div><dt>UF e situação</dt><dd>{{ selectedCompany.state }} · {{ selectedCompany.active ? 'Ativa' : 'Inativa' }}</dd></div></dl><footer class="cmp-panel-actions"><button class="cmp-link" type="button" :disabled="saving || loading" @click="changeCompanyStatus(selectedCompany)">{{ saving ? 'Salvando…' : selectedCompany.active ? 'Inativar empresa' : 'Reativar empresa' }}</button></footer></section>
        <section ref="lotsSection" class="cmp-panel cmp-company-lots"><header class="cmp-panel-heading"><div><h3>Histórico desta empresa</h3><p>Contagens da empresa em cada lote</p></div><RouterLink v-if="selectedCompany.active" class="cmp-link" :to="{ path: '/lotes/novo', query: { companyCnpj: selectedCompany.cnpj } }">Importar notas</RouterLink></header><p v-if="!activityReady" class="cmp-empty">O histórico não está disponível. Use Atualizar para consultar novamente.</p><p v-else-if="!selectedActivity.batches.length" class="cmp-empty">Nenhum lote importado para esta empresa.</p><div v-else class="cmp-lots-list"><article v-for="batch in selectedActivity.batches" :key="batch.id" class="cmp-lot"><strong>{{ batch.originalName || 'Lote sem nome' }}</strong><small>{{ dateTime(batch.receivedAt) }} · {{ batchCounts(batch).receivedNotes }} nota(s) · {{ batchCounts(batch).calculatedNotes }} calculada(s)</small><div class="cmp-lot-actions"><span class="cmp-badge" :class="{ warning: batchCounts(batch).pendingItems + batchCounts(batch).divergentItems + batchCounts(batch).reviewNotes > 0 }">{{ batchCounts(batch).pendingItems + batchCounts(batch).divergentItems }} item(ns) a conferir<template v-if="batchCounts(batch).reviewNotes"> · {{ batchCounts(batch).reviewNotes }} nota(s) em revisão</template></span><RouterLink class="cmp-link" :to="batchRoute(batch)">Abrir lote</RouterLink></div></article></div></section>
      </div>
      <p v-if="!selectedCompany.active" class="cmp-note"><AppIcon name="archive" /><span>Esta empresa está inativa para novas importações. Seu histórico continua disponível.</span></p>
    </template>
    <p v-else-if="screen === 'loading'" class="cmp-empty" role="status">Carregando empresa…</p>
    <section v-else class="cmp-panel cmp-empty"><p>Esta empresa não está disponível no cadastro atual.</p><button class="cmp-link" type="button" @click="navigate()">Voltar às empresas</button></section>
  </section>
</template>

<style scoped>
.companies-view { max-width: 1180px; margin: 0 auto; }
.cmp-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 17px; flex-wrap: wrap; }
.cmp-heading h2 { margin: 7px 0 0; color: #17233a; font-size: 26px; line-height: 1.2; font-weight: 650; letter-spacing: -.04em; overflow-wrap: anywhere; }
.cmp-heading-actions, .cmp-form-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; }
.cmp-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid #e1e7f0; background: #fff; color: #3f5274; border-radius: 9px; padding: 10px 13px; font-size: 12px; font-weight: 550; min-height: 40px; text-decoration: none; cursor: pointer; }
.cmp-button:hover:not(:disabled) { background: #f7f9ff; }
.cmp-button:disabled, .cmp-link:disabled { opacity: .55; cursor: default; }
.cmp-button.cmp-primary { background: #455fdb; border-color: #455fdb; color: #fff; box-shadow: 0 4px 10px #455fdb1a; }
.cmp-button.cmp-primary:hover:not(:disabled) { background: #354fca; border-color: #354fca; }
.cmp-link { display: inline-flex; align-items: center; border: 0; padding: 0; background: transparent; color: #455fdb; font-size: 12px; font-weight: 500; text-decoration: none; cursor: pointer; }
.cmp-link:hover:not(:disabled) { text-decoration: underline; }
.cmp-summary { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; margin-bottom: 14px; }
.cmp-summary button { display: flex; align-items: center; gap: 9px; padding: 10px; min-width: 0; border: 1px solid #dce5f2; border-radius: 11px; background: #fff; text-align: left; color: #263e64; cursor: pointer; }
.cmp-summary button:hover:not(:disabled) { background: #f5f8ff; }
.cmp-summary button[aria-pressed="true"] { background: #eaf0ff; border-color: #a9baea; }
.cmp-summary button:disabled { cursor: default; }
.cmp-icon, .cmp-avatar { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; flex: none; background: #eaf0fc; color: #4057ba; }
.cmp-summary strong { display: block; color: #24395e; font-size: 22px; font-variant-numeric: tabular-nums; line-height: 1.1; letter-spacing: -.03em; }
.cmp-summary small { display: block; margin-top: 2px; color: #526987; font-size: 11px; }
.cmp-filters { display: grid; grid-template-columns: minmax(0,1.45fr) minmax(0,.85fr) minmax(0,.8fr) auto; align-items: end; gap: 9px; margin-bottom: 16px; }
.cmp-filters .cmp-button { min-height: 45px; }
.cmp-field { display: flex; flex-direction: column; gap: 7px; min-width: 0; color: #6a788d; font-size: 12px; }
.cmp-field input, .cmp-field select { font-size: 13px; width: 100%; min-width: 0; }
.cmp-field small { color: #6a788d; font-size: 11px; line-height: 1.7; }
.cmp-field input[readonly] { background: #f2f5fa; color: #6a788d; }
.cmp-search { display: flex; align-items: center; gap: 8px; padding: 0 9px; border: 1px solid #cedaee; border-radius: 10px; background: white; }
.cmp-search .app-icon { color: #4864a0; width: 16px; height: 16px; }
.cmp-search input { min-height: 43px; border: 0; padding: 0; background: transparent; }
.cmp-search input:focus { outline: 0; }
.cmp-search:focus-within { outline: 2px solid #536edc; outline-offset: 2px; border-color: #536edc; }
.cmp-results-heading { display: flex; justify-content: space-between; gap: 12px; align-items: end; margin-bottom: 10px; }
.cmp-results-heading h3 { margin: 0; font-size: 16px; font-weight: 700; color: #243759; }
.cmp-results-heading p { margin: 4px 0 0; font-size: 12px; color: #536986; }
.cmp-results-heading > span { font-size: 12px; color: #536986; white-space: nowrap; }
.cmp-desk { display: grid; grid-template-columns: minmax(0,1.12fr) minmax(270px,1fr); align-items: start; gap: 13px; }
.cmp-queue { display: grid; align-content: start; gap: 3px; max-height: 470px; overflow: auto; padding: 6px; border: 1px solid #dae4f1; border-radius: 14px; background: white; box-shadow: 0 4px 13px #20386209; }
.cmp-entry { display: flex; align-items: center; gap: 9px; width: 100%; min-width: 0; padding: 9px; background: transparent; color: #263e64; text-align: left; border: 1px solid transparent; border-radius: 8px; cursor: pointer; }
.cmp-entry:hover { background: #f4f7ff; }
.cmp-entry[aria-pressed="true"] { background: #eaf0ff; border-color: #b0bfe9; }
.cmp-entry-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.cmp-entry-name strong { display: block; font-size: 13px; }
.cmp-entry-name small { display: block; color: #526987; font-size: 11px; margin-top: 3px; }
.cmp-entry-status { display: flex; flex-wrap: wrap; justify-content: end; gap: 4px; max-width: 40%; }
.cmp-avatar { font-size: 11px; font-weight: 750; }
.cmp-avatar.inactive { color: #65758c; background: #eff2f7; }
.cmp-badge { display: inline-flex; gap: 5px; align-items: center; border-radius: 6px; font-size: 10px; font-weight: 650; padding: 4px 7px; background: #eaf6f0; color: #23745c; width: fit-content; }
.cmp-badge::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; flex-shrink: 0; }
.cmp-badge.inactive { background: #eff2f7; color: #65758c; }
.cmp-badge.warning { background: #fff4df; color: #8b5b17; }
.cmp-panel .cmp-navy-heading { color: #f4f7ff; border: 0; background: linear-gradient(120deg,#152846,#263e74); }
.cmp-navy-heading .cmp-badge { margin-bottom: 6px; }
.cmp-panel-heading.cmp-navy-heading h3 { color: #f4f7ff; font-size: 17px; }
.cmp-panel-heading.cmp-navy-heading p { color: #d7e2fb; }
.cmp-preview-line { display: flex; align-items: start; gap: 6px; color: #506584; font-size: 12px; margin: 0 0 9px; overflow-wrap: anywhere; }
.cmp-preview-line .app-icon { width: 14px; height: 14px; }
.cmp-preview-recent { display: grid; gap: 2px; padding: 9px 0; border-top: 1px solid #e7edf7; overflow-wrap: anywhere; }
.cmp-preview-recent span, .cmp-preview-recent small { color: #526987; font-size: 11px; }
.cmp-preview-recent strong { color: #263e64; font-size: 12px; }
.cmp-preview-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 6px; }
.cmp-summary button:focus-visible, .cmp-entry:focus-visible, .cmp-button:focus-visible, .cmp-link:focus-visible { outline: 2px solid #5973db; outline-offset: -2px; }
.cmp-note { display: flex; gap: 8px; color: #76849a; font-size: 11px; line-height: 1.7; margin: 21px 0 0; }
.cmp-note .app-icon { width: 15px; height: 15px; margin-top: 2px; }
.cmp-panel { background: white; border: 1px solid #e1e7f0; border-radius: 16px; overflow: hidden; min-width: 0; }
.cmp-panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 20px; border-bottom: 1px solid #e8edf4; }
.cmp-panel-heading h3 { font-size: 15px; font-weight: 600; color: #243759; margin: 0; overflow-wrap: anywhere; }
.cmp-panel-heading p { margin: 6px 0 0; font-size: 12px; color: #6a788d; overflow-wrap: anywhere; }
.cmp-back { margin: 0 0 22px; }
.cmp-form { padding: 24px; }
.cmp-form fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 19px; min-width: 0; }
.cmp-form-two { display: grid; grid-template-columns: minmax(0,1fr) 120px; gap: 16px; }
.cmp-form-actions { margin-top: 6px; }
.cmp-detail-body { padding: 14px; }
.cmp-detail-facts { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 7px; margin: 0 0 12px; }
.cmp-detail-facts > div { padding: 8px; border-radius: 8px; background: #eef3fd; }
.cmp-detail-facts dt { color: #526987; font-size: 11px; }
.cmp-detail-facts dd { margin: 3px 0 0; color: #263d62; font-size: 22px; font-weight: 750; font-variant-numeric: tabular-nums; }
.cmp-progress { height: 6px; border-radius: 8px; background: #e9edf6; overflow: hidden; margin: 10px 0; }
.cmp-progress span { display: block; height: 100%; background: #455fdb; border-radius: 8px; }
.cmp-progress-label { display: flex; justify-content: space-between; gap: 10px; color: #6a788d; font-size: 12px; }
.cmp-detail-grid { display: grid; grid-template-columns: minmax(0,.85fr) minmax(0,1.15fr); gap: 18px; align-items: start; margin-top: 19px; }
.cmp-data-list { display: grid; gap: 18px; margin: 0; padding: 22px; }
.cmp-data-list dt { color: #6a788d; font-size: 11px; margin-bottom: 5px; }
.cmp-data-list dd { margin: 0; color: #2b3e60; font-size: 13px; overflow-wrap: anywhere; }
.cmp-panel-actions { padding: 17px 22px; border-top: 1px solid #e8edf4; display: flex; gap: 9px; align-items: center; flex-wrap: wrap; }
.cmp-company-lots { scroll-margin-top: 20px; }
.cmp-lots-list { padding: 4px 20px; }
.cmp-lot { padding: 18px 0; border-bottom: 1px solid #e8edf4; }
.cmp-lot:last-child { border: 0; }
.cmp-lot strong { font-size: 13px; font-weight: 550; display: block; color: #243759; overflow-wrap: anywhere; }
.cmp-lot small { color: #6a788d; font-size: 11px; display: block; margin: 6px 0 11px; }
.cmp-lot-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.cmp-empty { padding: 30px 22px; color: #6a788d; font-size: 13px; line-height: 1.7; }
.cmp-empty p { margin-top: 0; }
.cmp-warning { padding: 12px 15px; border-radius: 9px; color: #8b5b17; background: #fff4df; font-size: 13px; line-height: 1.6; }
@media (max-width: 1000px) {
  .cmp-detail-grid { grid-template-columns: 1fr; }
}
@media (max-width: 780px) {
  .cmp-desk { grid-template-columns: minmax(0,1fr); }
  .cmp-queue { max-height: 250px; }
}
@media (max-width: 650px) {
  .cmp-heading h2 { font-size: 24px; }
  .cmp-summary { gap: 6px; }
  .cmp-summary button { padding: 7px; }
  .cmp-summary .cmp-icon { display: none; }
  .cmp-filters { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .cmp-filters > label:first-child { grid-column: 1 / -1; }
  .cmp-results-heading, .cmp-panel-heading { flex-wrap: wrap; }
  .cmp-form { padding: 16px; }
  .cmp-form-two { grid-template-columns: minmax(0,1fr) 95px; }
}
@media (pointer: coarse) { .cmp-button, .cmp-link { min-height: 44px; } }

.companies-view > .notice { margin: 18px 0 26px; padding: 16px 20px; line-height: 1.65; border: 1px solid #c4dfd0; border-radius: 10px; }
.cmp-form-actions { padding-top: 14px; gap: 12px; }

.cmp-field select { appearance: none; cursor: pointer; }
</style>
