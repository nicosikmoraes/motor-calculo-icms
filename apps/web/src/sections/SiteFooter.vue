<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'
import { API_URL, REPOSITORY_URL } from '../config'
</script>

<template>
  <footer class="footer">
    <div class="container footer-inner">
      <p>ContabiliNico — projeto de Nicolas Moraes. Os pagamentos desta página usam o ambiente de testes do Mercado Pago.</p>
      <nav aria-label="Links do projeto">
        <a :href="REPOSITORY_URL" rel="noopener"><AppIcon name="github" /> Código no GitHub</a>
        <a :href="`${API_URL.replace(/\/+$/, '')}/docs`" rel="noopener">Documentação da API</a>
      </nav>
    </div>
  </footer>
</template>

<style scoped>
.footer { padding: 32px 0; color: #9aa9c2; background: var(--navy); font-size: 14px; }
.footer-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.footer p { margin: 0; max-width: 620px; line-height: 1.55; }
nav { display: flex; flex-wrap: wrap; gap: 20px; }
a { display: inline-flex; align-items: center; gap: 6px; color: #c5cfe0; text-decoration: none; }
a:hover { color: #fff; }
</style>
