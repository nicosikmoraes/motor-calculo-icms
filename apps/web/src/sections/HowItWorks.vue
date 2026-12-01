<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'

const steps = [
  { icon: 'upload', title: 'Importe as notas', text: 'Escolha os XMLs, uma pasta ou um ZIP. O ContabiliNico valida cada arquivo e reconhece a empresa de cada nota.' },
  { icon: 'calculator', title: 'O motor recalcula', text: 'Para cada item, ele escolhe a regra fiscal vigente, refaz a base, a alíquota e o imposto e guarda a memória de cálculo.' },
  { icon: 'check', title: 'Confira e exporte', text: 'Veja o declarado ao lado do calculado, resolva as pendências e exporte o resultado para Excel.' },
] as const
</script>

<template>
  <section id="como-funciona" class="section">
    <div class="container">
      <p class="eyebrow">Como funciona</p>
      <h2 class="section-title">Do XML ao relatório, sem digitar imposto à mão.</h2>
      <p class="section-lead">
        A conferência manual de ICMS é repetitiva e difícil de auditar. O ContabiliNico faz a conta inteira e mostra
        o caminho: qual regra usou, com quais valores e por que chegou ao resultado.
      </p>

      <ol class="steps">
        <li v-for="(step, index) in steps" :key="step.title" class="card step">
          <span class="step-number">{{ index + 1 }}</span>
          <span class="step-icon" aria-hidden="true"><AppIcon :name="step.icon" /></span>
          <h3>{{ step.title }}</h3>
          <p>{{ step.text }}</p>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin: 44px 0 0; padding: 0; list-style: none; counter-reset: step; }
.step { position: relative; padding: 28px; }
.step-number { position: absolute; top: 22px; right: 24px; color: #d3dae6; font-size: 40px; font-weight: 800; line-height: 1; }
.step-icon { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; background: var(--indigo-soft); color: var(--indigo); }
.step-icon .app-icon { width: 23px; height: 23px; }
.step h3 { margin: 20px 0 8px; font-size: 20px; letter-spacing: -.02em; }
.step p { margin: 0; color: var(--text-2); line-height: 1.6; }

@media (max-width: 860px) { .steps { grid-template-columns: minmax(0, 1fr); } }
</style>
