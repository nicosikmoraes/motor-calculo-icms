<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'
import { DOWNLOAD_URL, REPOSITORY_URL } from '../config'
</script>

<template>
  <section id="baixar" class="section">
    <div class="container">
      <div class="download card">
        <div class="download-copy">
          <p class="eyebrow">Baixar</p>
          <h2 class="section-title">Instale no Windows e comece pelo primeiro lote.</h2>
          <p class="section-lead">
            O instalador é gerado pela esteira do GitHub a cada versão, depois de passar pelos testes. Ele instala
            só para o seu usuário, sem pedir permissão de administrador.
          </p>
          <div class="download-actions">
            <a class="btn btn-primary" :href="DOWNLOAD_URL" rel="noopener"><AppIcon name="download" /> Baixar para Windows (64 bits)</a>
            <a class="btn btn-light" :href="`${REPOSITORY_URL}/releases`" rel="noopener"><AppIcon name="github" /> Todas as versões</a>
          </div>
        </div>

        <ul class="download-facts">
          <li><strong>Sistema</strong><span>Windows 10 ou 11, 64 bits</span></li>
          <li><strong>Internet</strong><span>Não precisa para calcular. Só para apoiar o projeto.</span></li>
          <li><strong>Seus dados</strong><span>Ficam num banco local, no seu computador.</span></li>
          <li><strong>Conferência</strong><span>Cada release traz o SHA-256 do instalador.</span></li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.download { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 40px; padding: clamp(28px, 5vw, 52px); }
.download-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
.download-facts { display: grid; align-content: center; gap: 0; margin: 0; padding: 0; list-style: none; }
.download-facts li { display: grid; gap: 3px; padding: 16px 0; border-bottom: 1px solid var(--border); }
.download-facts li:last-child { border-bottom: 0; }
.download-facts strong { color: var(--text-3); font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
.download-facts span { color: var(--text); }

@media (max-width: 860px) { .download { grid-template-columns: minmax(0, 1fr); } }
</style>
