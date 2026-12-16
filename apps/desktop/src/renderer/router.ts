import { createRouter, createWebHashHistory } from 'vue-router'
import InterchangeView from './views/data-management/InterchangeView.vue'
import MonthlyConferenceView from './views/reports/MonthlyConferenceView.vue'
import DocumentConflictsView from './views/documents/DocumentConflictsView.vue'
import DocumentReviewView from './views/documents/DocumentReviewView.vue'
import BackupView from './views/data-management/BackupView.vue'
import DashboardView from './views/dashboard/DashboardView.vue'
import CompaniesView from './views/registrations/CompaniesView.vue'
import FiscalCatalogView from './views/fiscal/FiscalCatalogView.vue'
import BatchHistoryView from './views/batches/BatchHistoryView.vue'
import BatchDetailView from './views/batches/BatchDetailView.vue'
import NewBatchView from './views/batches/NewBatchView.vue'
import BuiltinRulesView from './views/fiscal/BuiltinRulesView.vue'
import RegistrationAuditView from './views/registrations/RegistrationAuditView.vue'
import SupportProjectView from './views/donations/SupportProjectView.vue'
import SignInView from './views/auth/SignInView.vue'
import ReceivedDonationsView from './views/donations/ReceivedDonationsView.vue'
import { requireRole, requireSession } from './concerns/auth/navigation'

export const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior(to, from) {
    // A busca do histórico atualiza a URL sem deslocar o campo em edição.
    if (to.path === '/lotes' && from.path === to.path) return false
    return { top: 0 }
  },
  routes: [
    { path: '/conflitos-notas', component: DocumentConflictsView, meta: { title: 'Conflitos de notas' } },
    { path: '/revisao-documental', component: DocumentReviewView, meta: { title: 'Revisão documental' } },
    { path: '/conferencia-mensal', component: MonthlyConferenceView, meta: { title: 'Conferência mensal' } },
    { path: '/backup', component: BackupView, meta: { title: 'Backup' } },
    // Só o que usa a API pede conta; o fluxo fiscal é local e continua aberto.
    { path: '/apoio', component: SupportProjectView, beforeEnter: requireSession, meta: { title: 'Apoiar o projeto', requiresSession: true } },
    { path: '/entrar', component: SignInView, meta: { title: 'Entrar' } },
    { path: '/admin/doacoes', component: ReceivedDonationsView, beforeEnter: requireRole('ADMIN'), meta: { title: 'Doações recebidas', requiresSession: true } },
    { path: '/', component: DashboardView, meta: { title: 'Visão geral' } },
    { path: '/empresas', component: CompaniesView, meta: { title: 'Empresas' } },
    { path: '/transferencia', component: InterchangeView, meta: { title: 'Transferir cadastros' } },
    { path: '/auditoria', component: RegistrationAuditView, meta: { title: 'Auditoria' } },
    { path: '/perfis', component: FiscalCatalogView, meta: { title: 'Perfis fiscais' } },
    { path: '/regras', component: BuiltinRulesView, meta: { title: 'Regras propostas' } },
    { path: '/lotes', component: BatchHistoryView, meta: { title: 'Histórico de lotes' } },
    { path: '/lotes/:id', component: BatchDetailView, meta: { title: 'Conferência do lote' } },
    { path: '/lotes/novo', component: NewBatchView, meta: { title: 'Importar notas' } },
  ],
})
