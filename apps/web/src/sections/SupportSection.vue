<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { AuthSession, CardCheckoutSubmission, DonationOption, DonationOrderSummary } from '@motor/contracts'
import AppIcon from '../components/AppIcon.vue'
import AuthForm from '../components/AuthForm.vue'
import CardBrick from '../components/CardBrick.vue'
import { createApiClient, sessionTokenStore } from '../api/client'
import { cardDonationView } from '../concerns/card-donation-status'
import { donationIntentStore } from '../concerns/donation-intent'
import { API_URL } from '../config'

const session = ref<AuthSession | null>(null)
const expiredNotice = ref('')
const api = createApiClient({
  baseUrl: API_URL,
  store: sessionTokenStore(),
  onExpired: () => { session.value = null; expiredNotice.value = 'Sua sessão expirou. Entre de novo para continuar.' },
})

const booting = ref(true)
const busy = ref(false)
const error = ref('')
const options = ref<DonationOption[]>([])
const selectedOption = ref('')
const order = ref<DonationOrderSummary | null>(null)
const publicKey = ref('')
const brickKey = ref(0)
const intents = computed(() => (session.value ? donationIntentStore(session.value.email) : null))
const view = computed(() => (order.value ? cardDonationView(order.value) : null))

const money = (value: string | number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value))
const when = (iso?: string) => (iso ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso)) : '')

// Estados do pagamento (enum PaymentStatus da API), na ordem em que costumam aparecer.
const STATUS_LABEL: Record<string, string> = {
  pendente: 'Pagamento enviado ao Mercado Pago',
  em_analise: 'Em análise no Mercado Pago',
  indeterminada: 'Confirmando com o Mercado Pago',
  paga: 'Pago — confirmado pelo Mercado Pago',
  pago: 'Pago — confirmado pelo Mercado Pago',
  recusada: 'Pagamento recusado',
  expirada: 'Tentativa expirada',
  falha_na_criacao: 'Falha ao criar o pagamento',
  estornada: 'Estornado',
  estornado: 'Estornado',
}
const label = (status?: string | null) => (status ? STATUS_LABEL[status] ?? status.replace(/_/g, ' ') : 'Atualização')

async function run(task: () => Promise<void>): Promise<void> {
  error.value = ''
  busy.value = true
  try { await task() } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Não foi possível concluir agora.' } finally { busy.value = false }
}

async function loadAfterSignIn(): Promise<void> {
  await run(async () => {
    options.value = await api.options()
    selectedOption.value = options.value[0]?.id ?? ''
    const identity = intents.value!.current()
    order.value = identity.orderId ? await api.getOrder(identity.orderId, identity.intent) : null
    if (order.value && view.value?.canPay) publicKey.value = await api.publicKey()
    watchWhileConfirming()
  })
}

async function onSignedIn(value: AuthSession): Promise<void> {
  session.value = value
  expiredNotice.value = ''
  await loadAfterSignIn()
}

function signOut(): void {
  api.signOut()
  stopWatching()
  session.value = null
  order.value = null
}

async function createOrder(): Promise<void> {
  await run(async () => {
    const identity = intents.value!.current()
    order.value = await api.createOrder(identity.intent, selectedOption.value)
    intents.value!.attachOrder(order.value.orderId)
    publicKey.value = await api.publicKey()
    brickKey.value++
  })
}

async function pay(card: CardCheckoutSubmission): Promise<void> {
  if (!order.value) return
  const identity = intents.value!.current()
  await run(async () => {
    const result = await api.chargeCard(order.value!.orderId, identity.intent, intents.value!.newOperation(), card)
    order.value = result.order
    // O token do cartão vale uma vez: se puder pagar de novo, o formulário é montado outra vez.
    if (view.value?.canPay) brickKey.value++
    watchWhileConfirming()
  })
  if (error.value && view.value?.canPay) brickKey.value++
}

async function refresh(): Promise<void> {
  if (!order.value) return
  const identity = intents.value!.current()
  await run(async () => { order.value = (await api.getOrder(order.value!.orderId, identity.intent)) ?? order.value })
}

function startNew(): void {
  intents.value!.startNew()
  order.value = null
  error.value = ''
}

/* Enquanto o pedido está "em confirmação", a página pergunta à API de tempos em tempos.
 * Quem muda o pedido para "pago" é o webhook do Mercado Pago, no servidor — a página só observa. */
let timer: ReturnType<typeof setInterval> | undefined
let ticks = 0
function stopWatching(): void { if (timer) clearInterval(timer); timer = undefined }
function watchWhileConfirming(): void {
  stopWatching()
  if (view.value?.tone !== 'warning') return
  ticks = 0
  timer = setInterval(async () => {
    ticks++
    await refresh()
    if (view.value?.tone !== 'warning' || ticks >= 36) stopWatching()
  }, 5000)
}

onMounted(async () => {
  const restored = await api.restore()
  booting.value = false
  if (restored) await onSignedIn(restored)
})
onBeforeUnmount(stopWatching)
</script>

<template>
  <section id="apoiar" class="section support">
    <div class="container support-grid">
      <div class="support-copy">
        <p class="eyebrow">Apoiar o projeto</p>
        <h2 class="section-title">Gostou? Apoie quem mantém o ContabiliNico.</h2>
        <p class="section-lead">
          O app fiscal não precisa de conta. A conta existe só para o apoio: você cria, escolhe um valor
          e paga com cartão. A confirmação chega do Mercado Pago e o pedido muda sozinho aqui na página.
        </p>
        <ol class="flow">
          <li><span>1</span> Crie a conta ou entre</li>
          <li><span>2</span> Escolha o valor do apoio</li>
          <li><span>3</span> Pague com cartão no formulário do Mercado Pago</li>
          <li><span>4</span> Acompanhe o pedido até "Pago"</li>
        </ol>
        <p class="message neutral sandbox"><AppIcon name="info" />
          <span>Ambiente de testes (sandbox): use um <a href="https://www.mercadopago.com.br/developers/pt/docs/checkout-bricks/additional-content/your-integrations/test/cards" rel="noopener">cartão de teste do Mercado Pago</a>. Nenhum valor real é cobrado.</span>
        </p>
      </div>

      <div class="support-panel card" aria-live="polite">
        <p v-if="booting" class="muted">Conferindo sua sessão…</p>

        <AuthForm v-else-if="!session" :api="api" :notice="expiredNotice" @signed-in="onSignedIn" />

        <div v-else class="flow-panel">
          <div class="who">
            <span><AppIcon name="mail" /> {{ session.email }}</span>
            <button type="button" class="link" @click="signOut"><AppIcon name="logout" /> Sair</button>
          </div>

          <!-- Escolha do valor -->
          <form v-if="!order" class="choose" @submit.prevent="createOrder">
            <h3>Quanto você quer apoiar?</h3>
            <div v-if="options.length" class="options" role="radiogroup" aria-label="Valor do apoio">
              <label v-for="option in options" :key="option.id" class="option" :class="{ active: selectedOption === option.id }">
                <input v-model="selectedOption" type="radio" name="donation-option" :value="option.id" />
                {{ money(option.amount) }}
              </label>
            </div>
            <p v-else-if="!busy" class="muted">Nenhuma opção de apoio disponível agora.</p>
            <button class="btn btn-primary wide" type="submit" :disabled="busy || !selectedOption">
              {{ busy ? 'Criando pedido…' : 'Continuar para o pagamento' }}
            </button>
          </form>

          <!-- Pedido -->
          <div v-else class="order">
            <div class="order-head">
              <div>
                <span class="order-label">Pedido</span>
                <strong>{{ money(order.amount) }}</strong>
              </div>
              <span class="badge" :class="view?.tone">{{ view?.title }}</span>
            </div>
            <p class="message" :class="view?.tone" role="status">
              <AppIcon :name="view?.tone === 'success' ? 'check' : view?.tone === 'error' ? 'alert' : 'info'" /> {{ view?.detail }}
            </p>

            <CardBrick v-if="view?.canPay && publicKey" :key="brickKey" :public-key="publicKey" :amount="Number(order.amount)"
              :email="session.email" @submit="pay" @error="(message) => (error = message)" />

            <ol v-if="order.events?.length" class="timeline" aria-label="Histórico do pedido">
              <li v-for="(event, index) in order.events" :key="index">
                <strong>{{ label(event.status) }}</strong>
                <time v-if="event.occurredAt" :datetime="event.occurredAt">{{ when(event.occurredAt) }}</time>
              </li>
            </ol>

            <div class="order-actions">
              <button type="button" class="btn btn-light" :disabled="busy" @click="refresh"><AppIcon name="refresh" /> Atualizar situação</button>
              <button v-if="view?.canStartNew" type="button" class="btn btn-primary" @click="startNew">Fazer outro apoio</button>
            </div>
            <p class="muted small">Pedido {{ order.orderId }}</p>
          </div>
        </div>

        <p v-if="error" class="message error" role="alert"><AppIcon name="alert" /> {{ error }}</p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.support { background: linear-gradient(180deg, var(--bg) 0%, #e9eef8 100%); }
.support-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(32px, 5vw, 64px); align-items: start; }
.flow { display: grid; gap: 12px; margin: 30px 0; padding: 0; list-style: none; }
.flow li { display: flex; align-items: center; gap: 12px; color: var(--text); font-weight: 600; }
.flow span { display: grid; place-items: center; width: 28px; height: 28px; flex: none; border-radius: 50%; background: var(--navy); color: #fff; font-size: 13px; font-weight: 800; }
.sandbox a { color: inherit; font-weight: 700; }
.support-panel { display: grid; gap: 16px; padding: clamp(22px, 4vw, 36px); }
.muted { margin: 0; color: var(--text-3); }
.small { font-size: 12px; word-break: break-all; }
.who { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 16px; border-bottom: 1px solid var(--border); color: var(--text-2); font-size: 14px; }
.who span { display: inline-flex; align-items: center; gap: 7px; }
.link { display: inline-flex; align-items: center; gap: 6px; padding: 0; border: 0; background: none; color: var(--indigo); font-weight: 700; cursor: pointer; }
.flow-panel { display: grid; gap: 18px; }
h3 { margin: 0 0 14px; font-size: 20px; letter-spacing: -.02em; }
.choose { display: grid; gap: 16px; }
.choose h3 { margin: 0; }
.options { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px; }
.option { display: grid; place-items: center; min-height: 58px; border: 1.5px solid #cbd4e1; border-radius: 12px; background: #f8fafd; font-size: 18px; font-weight: 780; cursor: pointer; }
.option input { position: absolute; opacity: 0; pointer-events: none; }
.option.active { border-color: var(--indigo); background: var(--indigo-soft); color: #243759; box-shadow: 0 0 0 3px #455fdb22; }
.option:has(input:focus-visible) { outline: 3px solid var(--indigo); outline-offset: 2px; }
.wide { width: 100%; }
.order { display: grid; gap: 16px; }
.order-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.order-label { display: block; color: var(--text-3); font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
.order-head strong { font-size: 30px; letter-spacing: -.03em; }
.badge { padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 800; }
.badge.success { background: var(--success-soft); color: var(--success); }
.badge.warning { background: var(--warning-soft); color: var(--warning); }
.badge.error { background: var(--danger-soft); color: var(--danger); }
.badge.neutral { background: var(--indigo-soft); color: #243759; }
.timeline { display: grid; gap: 0; margin: 0; padding: 0 0 0 18px; border-left: 2px solid var(--border); list-style: none; }
.timeline li { position: relative; display: grid; gap: 2px; padding: 8px 0; font-size: 14px; }
.timeline li::before { content: ''; position: absolute; top: 14px; left: -24px; width: 10px; height: 10px; border-radius: 50%; background: var(--indigo); box-shadow: 0 0 0 3px #fff; }
.timeline time { color: var(--text-3); font-size: 12px; }
.order-actions { display: flex; flex-wrap: wrap; gap: 10px; }

@media (max-width: 900px) { .support-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
