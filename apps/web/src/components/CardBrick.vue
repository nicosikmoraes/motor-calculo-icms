<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { CardCheckoutSubmission } from '@motor/contracts'

/**
 * Formulário de cartão do Mercado Pago (Card Payment Brick). O número do cartão é digitado num iframe
 * do próprio Mercado Pago: esta página só recebe o token de uso único e o repassa à nossa API.
 */
const props = defineProps<{ publicKey: string; amount: number; email: string }>()
const emit = defineEmits<{ submit: [card: CardCheckoutSubmission]; error: [message: string] }>()

type BrickController = { unmount(): void }
type BrickFormData = { token: string; payment_method_id: string; issuer_id?: string | number; payer?: { identification?: { type: string; number: string } } }
type MercadoPagoCtor = new (publicKey: string, options: { locale: string }) => {
  bricks(): { create(kind: 'cardPayment', containerId: string, settings: unknown): Promise<BrickController> }
}

const SDK_URL = 'https://sdk.mercadopago.com/js/v2'
const containerId = `card-brick-${Math.random().toString(36).slice(2)}`
const loading = ref(true)
let brick: BrickController | undefined

function loadSdk(): Promise<MercadoPagoCtor> {
  const existing = (window as unknown as { MercadoPago?: MercadoPagoCtor }).MercadoPago
  if (existing) return Promise.resolve(existing)
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SDK_URL
    script.async = true
    script.onload = () => {
      const loaded = (window as unknown as { MercadoPago?: MercadoPagoCtor }).MercadoPago
      if (loaded) resolve(loaded)
      else reject(new Error('SDK sem MercadoPago'))
    }
    script.onerror = () => reject(new Error('SDK não carregou'))
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  try {
    const MercadoPago = await loadSdk()
    const mp = new MercadoPago(props.publicKey, { locale: 'pt-BR' })
    brick = await mp.bricks().create('cardPayment', containerId, {
      // amount é só para exibir; a API cobra o valor gravado no pedido.
      initialization: { amount: props.amount, payer: { email: props.email } },
      customization: { paymentMethods: { maxInstallments: 1, minInstallments: 1 } },
      callbacks: {
        onReady: () => { loading.value = false },
        onError: () => emit('error', 'O formulário do cartão não carregou. Recarregue a página e tente de novo.'),
        onSubmit: async (data: BrickFormData) => {
          emit('submit', {
            token: data.token,
            payment_method_id: data.payment_method_id,
            ...(data.issuer_id === undefined ? {} : { issuer_id: String(data.issuer_id) }),
            identification: { type: 'CPF', number: data.payer?.identification?.number ?? '' },
          })
        },
      },
    })
  } catch {
    loading.value = false
    emit('error', 'Não foi possível abrir o formulário do Mercado Pago. Confira sua conexão e recarregue a página.')
  }
})

onBeforeUnmount(() => brick?.unmount())
</script>

<template>
  <div>
    <p v-if="loading" class="loading" role="status">Carregando o formulário seguro do Mercado Pago…</p>
    <div :id="containerId" />
  </div>
</template>

<style scoped>
.loading { margin: 0 0 12px; color: var(--text-3); font-size: 14px; }
</style>
