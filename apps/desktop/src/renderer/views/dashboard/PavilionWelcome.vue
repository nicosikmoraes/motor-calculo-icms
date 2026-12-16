<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { itemCalculationStatus, type BatchDetail, type DashboardBatchSummary } from '@motor/contracts'
import { isCalculationEligibleCfop } from '@motor/domain'
import AppIcon from '../../components/ui/AppIcon.vue'
import { itemEstimatePremise } from '../../concerns/batches/item-estimates'

const props = defineProps<{ batch: DashboardBatchSummary | undefined; detail: BatchDetail | undefined }>()
defineEmits<{ resume: [batch: DashboardBatchSummary] }>()
const totals = computed(() => {
  const detail = props.detail
  if (!detail || detail.batch.id !== props.batch?.id) return undefined
  const eligible = detail.documents.flatMap(document => document.items)
    .filter(item => item.entryCalculationEligible !== false && isCalculationEligibleCfop(item.cfop))
  const calculated = eligible.filter(item => item.calculation.runId && itemCalculationStatus(item.calculation) === 'CALCULATED')
  return {
    xml: detail.occurrences.filter(occurrence => /\.xml$/i.test(occurrence.originalName)).length,
    eligible: eligible.length,
    calculated: calculated.length,
    estimated: calculated.filter(item => itemEstimatePremise(item.calculation)).length,
  }
})
const number = new Intl.NumberFormat('pt-BR')

function movePhoto(event: PointerEvent): void {
  if (event.pointerType !== 'mouse') return
  const panel = event.currentTarget as HTMLElement
  const { left, top, width, height } = panel.getBoundingClientRect()
  panel.style.setProperty('--pavilion-x', `${((event.clientX - left) / width - .5) * -13}px`)
  panel.style.setProperty('--pavilion-y', `${((event.clientY - top) / height - .5) * -9}px`)
}
function resetPhoto(event: PointerEvent): void {
  const panel = event.currentTarget as HTMLElement
  panel.style.removeProperty('--pavilion-x')
  panel.style.removeProperty('--pavilion-y')
}
</script>

<template>
  <div>
    <section class="pavilion" aria-labelledby="pavilion-title" @pointermove="movePhoto" @pointerleave="resetPhoto">
      <div class="pavilion-photo" aria-hidden="true"></div>
      <div class="pavilion-arches" aria-hidden="true"></div>
      <div class="pavilion-message">
        <h2 id="pavilion-title">Seu espaço fiscal</h2>
        <p>Acompanhe os resultados e retome a conferência de onde parou.</p>
        <template v-if="batch">
          <div class="pavilion-recent"><span>Último lote importado</span><strong>{{ batch.originalName || 'Lote fiscal' }}</strong></div>
          <button type="button" class="button primary" @click="$emit('resume', batch)">Retomar conferência</button>
        </template>
        <RouterLink v-else class="button primary" to="/lotes/novo">Importar notas</RouterLink>
      </div>
      <div v-if="totals" class="pavilion-totals">
        <h3>Resumo do último lote</h3>
        <dl>
          <div><dt>XMLs importados</dt><dd>{{ number.format(totals.xml) }}</dd></div>
          <div><dt>Itens calculados</dt><dd>{{ number.format(totals.calculated) }} / {{ number.format(totals.eligible) }}</dd></div>
          <div><dt>Estimativas com premissas</dt><dd>{{ number.format(totals.estimated) }}</dd></div>
        </dl>
      </div>
    </section>
    <nav class="pavilion-portals" aria-label="Atalhos de trabalho">
      <RouterLink to="/lotes" class="portal"><span class="portal-icon"><AppIcon name="history" /></span><strong>Histórico de lotes</strong><small>Encontre lotes importados</small></RouterLink>
      <button v-if="batch" class="portal portal-featured" type="button" @click="$emit('resume', batch)"><span class="portal-icon"><AppIcon name="document-check" /></span><strong>Conferência do lote</strong><small>Veja cálculos e premissas</small></button>
      <RouterLink v-else to="/conferencia-mensal" class="portal portal-featured"><span class="portal-icon"><AppIcon name="calendar" /></span><strong>Conferência mensal</strong><small>Confira os resultados por período</small></RouterLink>
      <RouterLink to="/lotes/novo" class="portal"><span class="portal-icon"><AppIcon name="plus" /></span><strong>Importar notas</strong><small>Inicie um lote com XMLs ou ZIP</small></RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.pavilion { position: relative; isolation: isolate; display: grid; grid-template-rows: 1fr auto; min-height: 465px; overflow: hidden; border-radius: 16px; color: white; background: #111c2e; }
.pavilion-photo, .pavilion::before { position: absolute; inset: 0; pointer-events: none; }
.pavilion-photo { z-index: -4; background: url('../../assets/pavilion.webp') 57% 52% / cover no-repeat; transform: translate3d(var(--pavilion-x, 0), var(--pavilion-y, 0), 0) scale(1.035); transition: transform .65s ease-out; }
.pavilion::before { z-index: -3; background: linear-gradient(90deg, #111c2ef7, #111c2edb 26%, #111c2e78 54%, #111c2e10 83%), linear-gradient(0deg, #111c2ef4, transparent 51%); content: ''; }
.pavilion-arches { position: absolute; z-index: -1; inset: 4% 6% -18% 49%; border: 1px solid #dce7ff59; border-radius: 55% 55% 0 0; mask-image: linear-gradient(#000 20%, #0008 70%, transparent 95%); pointer-events: none; animation: reveal-arch .9s ease-out both; }
.pavilion-arches::after { position: absolute; inset: 11px; border: 1px solid #b2c6ff43; border-radius: inherit; content: ''; }
.pavilion-message { align-self: center; width: min(100%, 530px); padding: 26px clamp(20px, 4vw, 55px) 28px; animation: pavilion-arrival .5s ease-out both; }
.pavilion-message h2 { max-width: 405px; margin: 0 0 12px; font-size: clamp(38px, 5.5vw, 72px); line-height: .99; letter-spacing: -.06em; }
.pavilion-message p { max-width: 270px; margin: 0 0 15px; color: #e1eaff; font-size: 14px; line-height: 1.5; }
.pavilion-recent { display: grid; gap: 4px; margin-bottom: 10px; font-size: 16px; overflow-wrap: anywhere; }
.pavilion-recent span { color: #c6d6ff; font-size: 11px; font-weight: 700; }
.pavilion-totals { margin: 0 clamp(20px, 4vw, 55px) 17px; padding-top: 12px; border-top: 1px solid #deebff61; }
.pavilion-totals h3 { margin: 0 0 9px; color: #dce7ff; font-size: 12px; }
.pavilion-totals dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 700px; margin: 0; }
.pavilion-totals dl div { display: flex; flex-direction: column-reverse; gap: 4px; min-width: 0; padding: 0 13px; border-left: 1px solid #dce7ff50; animation: pavilion-arrival .5s ease-out both; }
.pavilion-totals dl div:first-child { padding-left: 0; border: 0; }
.pavilion-totals dl div:nth-child(2) { animation-delay: 75ms; }
.pavilion-totals dl div:nth-child(3) { animation-delay: 150ms; }
.pavilion-totals dt { color: #dce7ff; font-size: 12px; line-height: 1.3; }
.pavilion-totals dd { margin: 0; font-size: clamp(22px, 3.5vw, 34px); font-weight: 730; line-height: 1.05; letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.pavilion-portals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 11px; margin-top: 12px; }
.portal { position: relative; isolation: isolate; display: grid; grid-template-columns: 38px minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; gap: 3px 10px; min-height: 82px; overflow: hidden; padding: 9px 12px; border: 1px solid #dce5f3; border-radius: 12px; color: #263c63; background: linear-gradient(113deg, #fff 34%, #f8faff); box-shadow: 0 4px 12px #17233a0d; text-align: left; text-decoration: none; cursor: pointer; transition: transform .22s, border-color .22s, box-shadow .22s; }
.portal-featured { border-color: #c8d7f3; background: linear-gradient(113deg, #f0f4ff, #f8faff); }
.portal::before, .portal::after { position: absolute; z-index: -1; right: -21px; bottom: -25px; width: 105px; height: 96px; transform: rotate(-13deg); border: 1px solid #a7b9ed68; border-bottom: 0; border-radius: 55px 55px 0 0; pointer-events: none; content: ''; }
.portal::after { right: -34px; bottom: -30px; width: 129px; height: 109px; opacity: .78; }
.portal:hover { transform: translateY(-3px); border-color: #9fb3eb; box-shadow: 0 9px 18px #17233a16; }
.portal:focus-visible { outline: 2px solid #455fdb; outline-offset: 3px; }
.portal-icon { display: grid; grid-row: 1 / 3; place-items: center; align-self: center; width: 38px; height: 38px; border: 1px solid #cdd9f3; border-radius: 11px; color: #405cc5; background: #edf2ff; }
.portal strong { align-self: end; font-size: 13px; }
.portal small { color: #536784; font-size: 11px; line-height: 1.35; }
@keyframes pavilion-arrival { from { opacity: .3; transform: translateY(9px); } }
@keyframes reveal-arch { from { opacity: 0; transform: translateY(8px) scale(.98); } }
:global(.motion-reduced) .pavilion-photo { transform: none; }
@media (prefers-reduced-motion: reduce) { .pavilion-photo { transform: none; } }
@media (max-width: 640px) { .pavilion-portals { grid-template-columns: 1fr; } .portal { min-height: 64px; } .pavilion { min-height: 390px; } }
</style>
