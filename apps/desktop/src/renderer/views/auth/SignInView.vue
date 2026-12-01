<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '../../components/ui/AppIcon.vue'
import { afterSignIn } from '../../concerns/auth/navigation'
import { passwordProblem } from '../../concerns/auth/password'
import { useAuthStore } from '../../stores/auth'

const auth = useAuthStore()

const route = useRoute()
const router = useRouter()
const mode = ref<'entrar' | 'criar'>('entrar')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref('')
const expired = computed(() => route.query.motivo === 'expirada')
const creating = computed(() => mode.value === 'criar')
const passwordReady = computed(() => password.value !== '' && passwordProblem(password.value) === null)

const benefits = [
  { icon: 'heart', title: 'Doações ligadas a você', text: 'Cada apoio fica registrado na sua conta, com a situação do pagamento.' },
  { icon: 'shield', title: 'Cartão fora do aplicativo', text: 'O cartão é digitado numa janela do Mercado Pago, separada do ContabiliNico.' },
  { icon: 'offline', title: 'O fiscal não depende disso', text: 'Lotes, cálculos e conferências continuam funcionando sem conta e sem internet.' },
] as const

function switchMode(next: 'entrar' | 'criar'): void {
  mode.value = next
  error.value = ''
}

async function submit(): Promise<void> {
  error.value = ''
  if (creating.value) {
    const problem = passwordProblem(password.value)
    if (problem) { error.value = problem; return }
  }
  busy.value = true
  try {
    if (creating.value) await auth.registerAccount(email.value, password.value)
    else await auth.signIn(email.value, password.value)
    password.value = ''
    await router.replace(afterSignIn(route.query.voltar))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível entrar agora.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="sign-in-page">
    <div class="sign-in-shell">
      <aside class="sign-in-aside">
        <div class="aside-brand">
          <span class="aside-mark" aria-hidden="true"><AppIcon name="document-check" /></span>
          <span>ContabiliNico</span>
        </div>

        <div class="aside-copy">
          <p class="aside-eyebrow">Apoio ao projeto</p>
          <h2>Apoie quem mantém o ContabiliNico.</h2>
          <p>A conta existe só para o apoio. Você entra uma vez e acompanha suas doações daqui.</p>
        </div>

        <ul class="benefits">
          <li v-for="benefit in benefits" :key="benefit.title">
            <span class="benefit-icon" aria-hidden="true"><AppIcon :name="benefit.icon" /></span>
            <span>
              <strong>{{ benefit.title }}</strong>
              <small>{{ benefit.text }}</small>
            </span>
          </li>
        </ul>
      </aside>

      <div class="sign-in-panel">
        <div class="tabs" role="tablist" aria-label="Escolha como continuar">
          <button type="button" role="tab" :aria-selected="mode === 'entrar'" :class="{ active: mode === 'entrar' }" @click="switchMode('entrar')">Entrar</button>
          <button type="button" role="tab" :aria-selected="mode === 'criar'" :class="{ active: mode === 'criar' }" @click="switchMode('criar')">Criar conta</button>
        </div>

        <header class="panel-header">
          <h1>{{ creating ? 'Crie sua conta' : 'Entre na sua conta' }}</h1>
          <p>{{ creating ? 'Leva menos de um minuto. Só precisamos de um e-mail e uma senha.' : 'Entre com o e-mail e a senha que você cadastrou.' }}</p>
        </header>

        <p v-if="expired" class="message notice" role="status">
          <AppIcon name="info" /> Sua sessão expirou. Entre de novo para continuar.
        </p>

        <form class="sign-in-form" @submit.prevent="submit">
          <div class="field">
            <label for="sign-in-email">E-mail</label>
            <div class="input-wrap">
              <AppIcon name="mail" />
              <input id="sign-in-email" v-model="email" type="email" autocomplete="email" required maxlength="254"
                placeholder="voce@exemplo.com.br" />
            </div>
          </div>

          <div class="field">
            <label for="sign-in-password">Senha</label>
            <div class="input-wrap">
              <AppIcon name="lock" />
              <input id="sign-in-password" v-model="password" :type="showPassword ? 'text' : 'password'" required maxlength="1024"
                :autocomplete="creating ? 'new-password' : 'current-password'"
                :aria-describedby="creating ? 'password-help' : undefined" />
              <button type="button" class="reveal" :aria-pressed="showPassword"
                :aria-label="showPassword ? 'Esconder senha' : 'Mostrar senha'" @click="showPassword = !showPassword">
                <AppIcon :name="showPassword ? 'eye-off' : 'eye'" />
              </button>
            </div>
            <small v-if="creating" id="password-help" class="hint" :class="{ ok: passwordReady }">
              <AppIcon :name="passwordReady ? 'check' : 'info'" />
              {{ passwordReady ? 'Senha dentro do tamanho aceito.' : 'De 8 a 72 caracteres.' }}
            </small>
          </div>

          <p v-if="error" class="message error" role="alert"><AppIcon name="alert" /> {{ error }}</p>

          <button class="submit" type="submit" :disabled="busy">
            {{ busy ? 'Enviando…' : creating ? 'Criar conta e entrar' : 'Entrar' }}
          </button>
        </form>

        <p class="switch-line">
          <template v-if="creating">Já tem conta? <button type="button" class="link" @click="switchMode('entrar')">Entrar</button></template>
          <template v-else>Ainda não tem conta? <button type="button" class="link" @click="switchMode('criar')">Criar agora</button></template>
        </p>
      </div>
    </div>

    <RouterLink class="back-link" to="/"><AppIcon name="arrow-left" /> Voltar às ferramentas fiscais</RouterLink>
  </section>
</template>

<style scoped>
.sign-in-page { max-width: 1040px; margin: 0 auto; }
.sign-in-shell { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); overflow: hidden; border: 1px solid #e1e7f0; border-radius: 20px; background: #fff; box-shadow: 0 24px 60px #111c2e14; }

/* Lado institucional: mesma linguagem do banner da visão geral. */
.sign-in-aside { position: relative; display: flex; flex-direction: column; gap: 36px; padding: 40px; overflow: hidden; color: #e9eef7;
  background: radial-gradient(120% 80% at 100% 0%, #455fdb55 0%, transparent 60%), radial-gradient(90% 60% at 0% 100%, #5675f033 0%, transparent 65%), #111c2e; }
.aside-brand { display: flex; align-items: center; gap: 10px; font-size: 17px; font-weight: 750; letter-spacing: -.03em; }
.aside-mark { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: #5675f0; color: #fff; }
.aside-mark .app-icon { width: 22px; height: 22px; }
.aside-copy h2 { margin: 10px 0 14px; color: #fff; font-size: 32px; font-weight: 750; line-height: 1.12; letter-spacing: -.035em; }
.aside-copy p { margin: 0; max-width: 380px; color: #b7c3d8; line-height: 1.6; }
.aside-eyebrow { color: #9db0ff !important; font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
.benefits { display: grid; gap: 18px; margin: auto 0 0; padding: 0; list-style: none; }
.benefits li { display: flex; gap: 14px; align-items: flex-start; }
.benefit-icon { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border: 1px solid #ffffff1f; border-radius: 10px; background: #ffffff0f; color: #c5d0ff; }
.benefits strong { display: block; color: #fff; font-size: 14px; }
.benefits small { display: block; margin-top: 3px; color: #9aa9c2; font-size: 13px; line-height: 1.5; }

/* Formulário. */
.sign-in-panel { display: flex; flex-direction: column; padding: 40px clamp(28px, 4vw, 52px); }
.tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: #edf1f7; }
.tabs button { min-height: 38px; border: 0; border-radius: 9px; background: transparent; color: #52647f; font-weight: 700; cursor: pointer; transition: background .15s, color .15s; }
.tabs button:hover:not(.active) { color: #243759; }
.tabs button.active { background: #fff; color: #243759; box-shadow: 0 1px 3px #18253a22; }
.panel-header { margin: 30px 0 22px; }
.panel-header h1 { margin: 0 0 8px; color: #172033; font-size: 28px; font-weight: 750; letter-spacing: -.03em; }
.panel-header p { margin: 0; color: #6a788d; line-height: 1.55; }

.sign-in-form { display: grid; gap: 18px; }
.field { display: grid; gap: 7px; }
.field label { color: #243650; font-size: 14px; font-weight: 700; }
.input-wrap { position: relative; display: flex; align-items: center; }
.input-wrap > .app-icon { position: absolute; left: 14px; color: #8a97ab; pointer-events: none; }
.input-wrap input { width: 100%; min-height: 48px; padding: 0 14px 0 42px; border: 1px solid #cbd4e1; border-radius: 10px; background: #f8fafd; color: #18243a; transition: border-color .15s, box-shadow .15s, background .15s; }
.input-wrap input::placeholder { color: #a3adbd; }
.input-wrap input:hover { border-color: #aebbd0; }
.input-wrap input:focus { outline: none; border-color: #455fdb; background: #fff; box-shadow: 0 0 0 4px #455fdb22; }
.input-wrap input#sign-in-password { padding-right: 48px; }
.reveal { position: absolute; right: 6px; display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: 8px; background: transparent; color: #6a788d; cursor: pointer; }
.reveal:hover { background: #edf1f7; color: #243759; }
.hint { display: flex; align-items: center; gap: 6px; color: #738198; font-size: 13px; }
.hint .app-icon { width: 15px; height: 15px; }
.hint.ok { color: #1f7a4d; }

.message { display: flex; align-items: flex-start; gap: 8px; margin: 0; padding: 12px 14px; border-radius: 10px; font-size: 14px; line-height: 1.45; }
.message .app-icon { margin-top: 1px; }
.notice { margin-bottom: 18px; background: #fff5df; color: #785000; }
.error { background: #fdecee; color: #a22d35; }

.submit { min-height: 48px; margin-top: 4px; border: 0; border-radius: 10px; background: #455fdb; color: #fff; font-weight: 700; cursor: pointer; box-shadow: 0 6px 16px #455fdb33; transition: background .15s; }
.submit:not(:disabled):hover { background: #344bc5; }
.submit:disabled { opacity: .55; cursor: wait; }

.switch-line { margin: 22px 0 0; color: #6a788d; font-size: 14px; text-align: center; }
.link { padding: 0; border: 0; background: none; color: #455fdb; font-weight: 700; cursor: pointer; }
.link:hover { text-decoration: underline; }

.tabs button:focus-visible, .reveal:focus-visible, .submit:focus-visible, .link:focus-visible, .back-link:focus-visible { outline: 3px solid #455fdb; outline-offset: 2px; }

.back-link { display: inline-flex; align-items: center; gap: 6px; margin-top: 22px; color: #52647f; font-size: 14px; text-decoration: none; }
.back-link:hover { color: #455fdb; }

@media (max-width: 980px) {
  .sign-in-shell { grid-template-columns: minmax(0, 1fr); }
  .sign-in-aside { gap: 22px; padding: 28px; }
  .aside-copy h2 { font-size: 26px; }
  .benefits { margin-top: 0; }
  .sign-in-panel { padding: 30px 24px; }
}
</style>
