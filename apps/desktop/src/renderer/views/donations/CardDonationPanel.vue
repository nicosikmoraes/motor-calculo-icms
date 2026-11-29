<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { DonationOption, DonationOrderSummary } from '@motor/contracts'
import { cardDonationView } from '../../concerns/donations/card-donation-status'
import { forgetCardDonation, listDonationOptions, loadCardDonation, payCardDonation, startCardDonation } from '../../services/card-donations'

const options = ref<readonly DonationOption[]>([])
const order = ref<DonationOrderSummary | null>(null)
const busy = ref(false)
const error = ref('')
const view = computed(() => (order.value ? cardDonationView(order.value) : null))
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

async function run(action: () => Promise<void>): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try { await action() }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Não foi possível concluir agora.' }
  finally { busy.value = false }
}

const choose = (optionId: string) => run(async () => {
  order.value = await startCardDonation(optionId)
  order.value = (await payCardDonation()) ?? order.value
})
const pay = () => run(async () => { order.value = (await payCardDonation()) ?? order.value })
const refresh = () => run(async () => { order.value = await loadCardDonation() })
function startNew(): void {
  forgetCardDonation()
  order.value = null
}

onMounted(() => run(async () => {
  const [available, current] = await Promise.all([listDonationOptions(), loadCardDonation()])
  options.value = available
  order.value = current
}))
</script>

<template>
  <div class="card-panel">
    <span class="test-badge">AMBIENTE DE TESTES · MERCADO PAGO</span>

    <template v-if="!order">
      <h2>Escolha um valor</h2>
      <div class="options" role="group" aria-label="Opções de apoio">
        <button v-for="option in options" :key="option.id" class="option" type="button" :disabled="busy" @click="choose(option.id)">
          {{ money.format(Number(option.amount)) }}
        </button>
      </div>
      <p class="hint">O pagamento abre numa janela com o formulário do Mercado Pago. O valor é o do pedido, definido no servidor.</p>
    </template>

    <template v-else-if="view">
      <div class="status" :data-tone="view.tone" role="status">
        <span class="label">Situação</span>
        <strong>{{ view.title }}</strong>
        <span>{{ view.detail }}</span>
      </div>
      <p class="amount">Doação de <strong>{{ money.format(Number(order.amount)) }}</strong></p>
      <div class="actions">
        <button v-if="view.canPay" class="button primary" type="button" :disabled="busy" @click="pay">
          {{ busy ? 'Aguardando o pagamento…' : view.tone === 'error' ? 'Tentar com outro cartão' : 'Pagar com cartão' }}
        </button>
        <button v-if="view.canStartNew" class="button secondary" type="button" :disabled="busy" @click="startNew">Fazer outra doação</button>
        <button v-if="!view.canStartNew" class="text-button" type="button" :disabled="busy" @click="refresh">Atualizar situação</button>
      </div>
    </template>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.card-panel { margin-top: 28px; padding: 28px; border: 1px solid #dce3ed; border-radius: 16px; background: #fff; box-shadow: 0 12px 32px #18253a0b; }
.test-badge { display: inline-flex; padding: 6px 10px; border-radius: 999px; background: #fff2d9; color: #785000; font-size: 11px; font-weight: 800; letter-spacing: .08em; }
h2 { margin: 20px 0 12px; color: #28364d; font-size: 18px; }
.options { display: flex; flex-wrap: wrap; gap: 12px; }
.option { min-width: 120px; padding: 16px 20px; border: 1px solid #cbd4e1; border-radius: 12px; background: #fff; color: #18243a; font: inherit; font-size: 20px; font-weight: 700; cursor: pointer; }
.option:hover:not(:disabled) { border-color: #455fdb; }
.option:disabled, .button:disabled, .text-button:disabled { opacity: .6; cursor: wait; }
.hint { color: #738198; font-size: 13px; line-height: 1.55; }
.status { display: grid; gap: 6px; margin: 20px 0 8px; padding: 18px; border-radius: 12px; background: #f2f5fa; color: #26364f; }
.status[data-tone='success'] { background: #e8f6ed; color: #185c34; }
.status[data-tone='warning'] { background: #fff2d9; color: #785000; }
.status[data-tone='error'] { background: #fde8ea; color: #a22d35; }
.label { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
.amount { color: #26364f; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
.button { padding: 11px 16px; border: 0; border-radius: 9px; font: inherit; font-weight: 700; cursor: pointer; }
.primary { color: #fff; background: #455fdb; }
.secondary { color: #31466e; background: #edf1f8; }
.text-button { padding: 9px 0; border: 0; background: transparent; color: #455fdb; font: inherit; cursor: pointer; }
.error { color: #a22d35; }
</style>
