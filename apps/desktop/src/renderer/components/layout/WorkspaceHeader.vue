<script setup lang="ts">
import { useRoute, useRouter, RouterLink } from 'vue-router'
import AppIcon from '../ui/AppIcon.vue'

const route = useRoute()
const router = useRouter()

async function findBatch(): Promise<void> {
  await router.push({ path: '/lotes', query: { ...(route.path === '/lotes' ? route.query : {}), buscar: '1' } })
  document.getElementById('batch-history-search')?.focus()
}
</script>

<template>
  <header class="workspace-header">
    <span class="workspace-title">{{ route.meta.title || 'Área de trabalho' }}</span>
    <div class="workspace-actions">
      <button class="workspace-search" type="button" @click="findBatch">
        <AppIcon name="search" />Buscar lote
      </button>
      <RouterLink class="workspace-import" to="/lotes/novo">
        <span class="action-symbol"><AppIcon name="plus" /></span>Importar notas
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
.workspace-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: var(--workspace-header-height); padding: 8px var(--workspace-gutter); color: #f5f8ff; }
.workspace-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 17px; font-weight: 730; text-shadow: 0 1px 3px #0a193d94; }
.workspace-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.workspace-actions :is(button, a) { position: relative; isolation: isolate; display: inline-flex; align-items: center; gap: 7px; min-height: 42px; padding: 4px 12px; border: 1px solid #d2dfff68; border-radius: 12px; color: #fff; white-space: nowrap; font-size: 13px; font-weight: 700; text-decoration: none; cursor: pointer; transition: background .18s, box-shadow .18s, border-color .18s; }
.workspace-search { background: #182d577d; box-shadow: inset 0 1px 0 #f4f7ff12; }
.workspace-search:hover { background: #223d74; border-color: #d8e5ffac; }
.workspace-actions .workspace-import { overflow: hidden; padding-left: 5px; background: linear-gradient(138deg, #6384ea 0%, #4164cd 47%, #314bb2 100%); border-color: #aabcfb92; box-shadow: inset 0 1px 0 #eef3ff59, 0 6px 14px #0c1a476b; }
.workspace-import::after { position: absolute; z-index: -1; right: -28px; bottom: -31px; width: 90px; height: 70px; transform: rotate(-22deg); border: 1px solid #ceddff66; border-bottom: 0; border-radius: 45px 45px 0 0; pointer-events: none; content: ''; }
.workspace-actions .workspace-import:hover { background: linear-gradient(138deg, #7094f4, #4a72dd 47%, #3957c1); border-color: #e1e9ff; }
.action-symbol { display: grid; place-items: center; flex: none; width: 29px; height: 29px; border: 1px solid #f5f8ff4f; border-radius: 8px; background: #f5f8ff21; }
.workspace-actions :is(button, a):focus-visible { outline: 2px solid #eff4ff; outline-offset: 3px; }
@media (max-width: 550px) {
  .workspace-header { flex-wrap: wrap; gap: 7px; }
  .workspace-title { font-size: 15px; }
}
</style>
