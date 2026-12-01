<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AuthSession } from '@motor/contracts'
import AppIcon from './AppIcon.vue'
import type { ApiClient } from '../api/client'
import { passwordProblem } from '../concerns/password'

const props = defineProps<{ api: ApiClient; notice?: string }>()
const emit = defineEmits<{ signedIn: [session: AuthSession] }>()

const mode = ref<'entrar' | 'criar'>('criar')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref('')
const creating = computed(() => mode.value === 'criar')
const passwordReady = computed(() => password.value !== '' && passwordProblem(password.value) === null)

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
    const session = creating.value
      ? await props.api.register(email.value, password.value)
      : await props.api.signIn(email.value, password.value)
    password.value = ''
    emit('signedIn', session)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível entrar agora.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="auth">
    <div class="tabs" role="tablist" aria-label="Escolha como continuar">
      <button type="button" role="tab" :aria-selected="creating" :class="{ active: creating }" @click="switchMode('criar')">Criar conta</button>
      <button type="button" role="tab" :aria-selected="!creating" :class="{ active: !creating }" @click="switchMode('entrar')">Já tenho conta</button>
    </div>

    <p v-if="notice" class="message warning" role="status"><AppIcon name="info" /> {{ notice }}</p>

    <form class="form" @submit.prevent="submit">
      <div class="field">
        <label for="web-email">E-mail</label>
        <div class="input-wrap">
          <AppIcon name="mail" />
          <input id="web-email" v-model="email" type="email" autocomplete="email" required maxlength="254" placeholder="voce@exemplo.com.br" />
        </div>
      </div>
      <div class="field">
        <label for="web-password">Senha</label>
        <div class="input-wrap">
          <AppIcon name="lock" />
          <input id="web-password" v-model="password" :type="showPassword ? 'text' : 'password'" required maxlength="1024"
            :autocomplete="creating ? 'new-password' : 'current-password'" :aria-describedby="creating ? 'web-password-help' : undefined" />
          <button type="button" class="reveal" :aria-pressed="showPassword" :aria-label="showPassword ? 'Esconder senha' : 'Mostrar senha'"
            @click="showPassword = !showPassword">
            <AppIcon :name="showPassword ? 'eye-off' : 'eye'" />
          </button>
        </div>
        <small v-if="creating" id="web-password-help" class="hint" :class="{ ok: passwordReady }">
          <AppIcon :name="passwordReady ? 'check' : 'info'" />
          {{ passwordReady ? 'Senha dentro do tamanho aceito.' : 'De 8 a 72 caracteres.' }}
        </small>
      </div>

      <p v-if="error" class="message error" role="alert"><AppIcon name="alert" /> {{ error }}</p>

      <button class="btn btn-primary submit" type="submit" :disabled="busy">
        {{ busy ? 'Enviando…' : creating ? 'Criar conta e continuar' : 'Entrar e continuar' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: #edf1f7; }
.tabs button { min-height: 40px; border: 0; border-radius: 9px; background: transparent; color: var(--text-2); font-weight: 700; cursor: pointer; }
.tabs button.active { background: #fff; color: #243759; box-shadow: 0 1px 3px #18253a22; }
.auth > .message { margin-top: 18px; }
.form { display: grid; gap: 18px; margin-top: 22px; }
.field { display: grid; gap: 7px; }
label { color: #243650; font-size: 14px; font-weight: 700; }
.input-wrap { position: relative; display: flex; align-items: center; }
.input-wrap > .app-icon { position: absolute; left: 14px; color: #8a97ab; pointer-events: none; }
input { width: 100%; min-height: 50px; padding: 0 48px 0 42px; border: 1px solid #cbd4e1; border-radius: 10px; background: #f8fafd; color: #18243a; font-size: 16px; }
input::placeholder { color: #a3adbd; }
input:focus { outline: none; border-color: var(--indigo); background: #fff; box-shadow: 0 0 0 4px #455fdb22; }
.reveal { position: absolute; right: 6px; display: grid; place-items: center; width: 38px; height: 38px; border: 0; border-radius: 8px; background: transparent; color: var(--text-3); cursor: pointer; }
.reveal:hover { background: #edf1f7; }
.hint { display: flex; align-items: center; gap: 6px; color: #738198; font-size: 13px; }
.hint .app-icon { width: 15px; height: 15px; }
.hint.ok { color: var(--success); }
.submit { width: 100%; }
</style>
