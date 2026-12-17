<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import appIcon from '../../assets/pavilion-brand.svg'
import AppIcon from '../ui/AppIcon.vue'
import { useAuthStore } from '../../stores/auth'

defineProps<{ version: string }>()
const reducedMotion = defineModel<boolean>('reducedMotion', { required: true })

const auth = useAuthStore()
const route = useRoute()
const toolsSelected = computed(() => ['/transferencia', '/backup', '/auditoria', '/perfis', '/regras', '/conflitos-notas', '/revisao-documental'].includes(route.path))
</script>

<template>
  <aside class="sidebar">
    <RouterLink to="/" class="brand">
      <img class="brand-mark" :src="appIcon" alt="" width="29" height="29" draggable="false" />
      <span>ContabiliNico</span>
    </RouterLink>

    <div class="primary-navigation"><nav aria-label="Navegação principal">
      <RouterLink to="/"><AppIcon name="dashboard" />Visão geral</RouterLink>
      <RouterLink to="/lotes" :class="{ 'section-active': route.path.startsWith('/lotes/') && route.path !== '/lotes/novo' }"><AppIcon name="history" />Histórico de lotes</RouterLink>
      <RouterLink to="/empresas"><AppIcon name="companies" />Empresas</RouterLink>
      <RouterLink to="/conferencia-mensal"><AppIcon name="calendar" />Conferência mensal</RouterLink>
      <RouterLink to="/apoio"><AppIcon name="briefcase" />Apoiar o projeto</RouterLink>
      <RouterLink v-if="auth.canSeeReceivedDonations" to="/admin/doacoes"><AppIcon name="archive" />Doações recebidas</RouterLink>
    </nav></div>

    <div class="sidebar-footer">
      <details class="sidebar-tools" :open="toolsSelected"><summary><AppIcon name="settings" />Configurações</summary><nav aria-label="Configurações e ferramentas">
        <RouterLink to="/perfis">Perfis fiscais</RouterLink><RouterLink to="/regras">Regras propostas</RouterLink>
        <RouterLink to="/conflitos-notas">Conflitos de notas</RouterLink><RouterLink to="/revisao-documental">Revisão documental</RouterLink>
        <RouterLink to="/auditoria">Auditoria</RouterLink><RouterLink to="/transferencia">Transferir cadastros</RouterLink><RouterLink to="/backup">Backup</RouterLink>
      </nav></details>
      <button class="motion-toggle" type="button" :aria-pressed="reducedMotion" @click="reducedMotion = !reducedMotion">Reduzir animações</button>
      <span class="local-indicator">Dados neste dispositivo</span>
      <p class="version">Versão {{ version || '…' }}</p>
    </div>
  </aside>
</template>

<style scoped>
.sidebar { position: sticky; top: var(--window-titlebar-height); isolation: isolate; align-self: start; height: var(--app-content-height); overflow-y: auto; display: flex; flex-direction: column; gap: 14px; padding: 0 12px 15px; color: #e9eef7; }
.sidebar::before, .sidebar::after { position: absolute; inset: 0; pointer-events: none; content: ''; }
.sidebar::before { z-index: -2; background: var(--workspace-photo) 73% center / cover no-repeat; mask-image: linear-gradient(180deg, transparent 0 85px, #0004 145px, #000 267px); }
.sidebar::after { z-index: -1; background: linear-gradient(180deg, transparent 0 49px, #142b568c 155px, #142b5677 53%, #111c2ef0); }
.brand, .primary-navigation, .sidebar-footer { flex-shrink: 0; }
.brand { display: flex; align-items: center; gap: 7px; min-height: var(--workspace-header-height); padding: 0 5px; color: #f6f9ff; font-size: 16px; font-weight: 750; letter-spacing: -.04em; text-decoration: none; }
.brand-mark { display: block; flex: none; }
.sidebar nav { display: grid; gap: 5px; }
.sidebar nav a { display: flex; gap: 8px; align-items: center; min-height: 38px; padding: 9px; color: #dce7f9; border-radius: 7px; font-size: 12px; font-weight: 650; text-decoration: none; text-shadow: 0 1px 3px #10213f; transition: background-color .16s ease, color .16s ease; }
.sidebar nav a .app-icon { color: #c0d2f0; }
.sidebar nav a:not(.router-link-exact-active, .section-active):hover { color: #fff; background-color: #e5edff14; }
.sidebar nav a:not(.router-link-exact-active, .section-active):hover .app-icon { color: inherit; }
.sidebar nav a:is(.router-link-exact-active, .section-active) { color: #b7f1df; background: linear-gradient(90deg,#0a1a31a8,#0a1a311a); }
.sidebar nav a:is(.router-link-exact-active, .section-active) .app-icon { color: inherit; }
.sidebar nav a:focus-visible { outline: 2px solid #b7f1df; outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) {
  .sidebar nav a { transition: none; }
}
.sidebar-footer { margin-top: auto; padding-top: 12px; }
.sidebar-tools { margin-bottom: 20px; border-top: 1px solid #29364c; padding-top: 11px; }
.sidebar-tools summary { display: flex; align-items: center; gap: 10px; padding: 12px 11px; color: #b5c1d4; font-size: 13px; border-radius: 9px; cursor: pointer; }
.sidebar-tools summary:hover { color: white; background: #202d43; }
.sidebar-tools nav { margin-top: 7px; }
.sidebar-tools nav a { padding: 9px 12px; font-size: 12px; }
.local-indicator { display: inline-flex; align-items: center; gap: 8px; color: #a8b9d0; font-size: 11px; margin-left: 11px; }
.local-indicator::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #43bf91; }
.motion-toggle { display: block; margin: 0 0 10px 9px; padding: 3px 5px; border: 1px solid transparent; border-radius: 5px; color: #e0eaff; background: transparent; font-size: 11px; cursor: pointer; }
.motion-toggle[aria-pressed=true] { border-color: #93abd87a; background: #314f86a3; }
.version { margin: 10px 11px 0; color: #7c90ad; font-size: 11px; }
@media (max-width: 900px) {
  .sidebar { position: static; height: auto; overflow: visible; gap: 14px; padding: 16px; }
  .brand { min-height: 38px; padding: 0 5px; }
  .sidebar nav { display: flex; flex-wrap: wrap; gap: 5px; }
  .sidebar nav a { padding: 10px; }
  .sidebar-footer { margin: 0; padding: 0; }
  .sidebar-tools { border: 0; padding: 0; margin: 0; }
  .sidebar-tools summary { padding: 8px 10px; width: fit-content; }
  .local-indicator, .version { display: none; }
}
</style>
