<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'

const features = [
  { icon: 'document-check', title: 'Memória de cálculo', text: 'Cada resultado mostra a regra, a fórmula e as entradas usadas. Dá para explicar qualquer número.' },
  { icon: 'alert', title: 'Pendência explícita', text: 'Quando falta dado para concluir com segurança, o item vira pendência com motivo — nunca um valor inventado.' },
  { icon: 'layers', title: 'Regras versionadas', text: 'Regras fiscais têm vigência e versão. Uma regra publicada não muda por trás de um cálculo antigo.' },
  { icon: 'calendar', title: 'Conferência mensal', text: 'Acompanhe por empresa e por período o que foi recebido, calculado e o que ainda falta conferir.' },
  { icon: 'table', title: 'Exportação para Excel', text: 'O resultado sai numa planilha com declarado, calculado e diferença, pronta para o fechamento.' },
  { icon: 'archive', title: 'Backup local', text: 'Os dados ficam num banco no seu computador, com cópia de segurança e restauração pelo próprio app.' },
] as const
</script>

<template>
  <section id="recursos" class="section features">
    <div class="container">
      <p class="eyebrow">Recursos</p>
      <h2 class="section-title">Feito para quem precisa defender o número.</h2>
      <p class="section-lead">O foco é o ICMS das operações no Paraná, com os documentos fiscais tratados de ponta a ponta.</p>

      <ul class="feature-grid">
        <li v-for="feature in features" :key="feature.title">
          <span class="feature-icon" aria-hidden="true"><AppIcon :name="feature.icon" /></span>
          <div>
            <h3>{{ feature.title }}</h3>
            <p>{{ feature.text }}</p>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.features { border-block: 1px solid var(--border); background: var(--surface); }
.feature-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 34px 40px; margin: 48px 0 0; padding: 0; list-style: none; }
.feature-grid li { display: flex; gap: 16px; align-items: flex-start; }
.feature-icon { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border-radius: 11px; background: var(--navy); color: #c5d0ff; }
h3 { margin: 2px 0 6px; font-size: 17px; letter-spacing: -.01em; }
p { margin: 0; color: var(--text-2); line-height: 1.6; }

@media (max-width: 900px) { .feature-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .feature-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
