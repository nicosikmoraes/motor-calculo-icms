<script setup lang="ts">
import { useWorkspaceStore } from '../../stores/workspace'
import { RendererErrorMessage } from '../../concerns/ipc/error-messages'
import { ref } from 'vue'
import appIcon from '../../../../build/icon.svg'

const workspaceStore = useWorkspaceStore()
const name = ref('')
const saving = ref(false)
const restoring = ref(false)
const error = ref('')

async function restoreBackup(): Promise<void> {
  restoring.value = true
  error.value = ''
  try { await window.desktopApi.restoreBackup() }
  catch (cause) { error.value = cause instanceof Error ? cause.message : 'Não foi possível restaurar o backup.' }
  finally { restoring.value = false }
}

async function createOrganization(): Promise<void> {
  error.value = ''
  saving.value = true
  try {
    await workspaceStore.createOrganization({ name: name.value })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : RendererErrorMessage.OFFICE_CREATE
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="onboarding-shell">
    <section class="onboarding-content" aria-labelledby="onboarding-title">
      <div class="onboarding-brand">
        <img :src="appIcon" alt="" width="40" height="40" draggable="false" />
        <span>ContabiliNico</span>
      </div>
      <h1 id="onboarding-title">Boas-vindas</h1>
      <p class="onboarding-intro">Crie o espaço do seu escritório para começar a conferência fiscal.</p>

      <form class="onboarding-form" @submit.prevent="createOrganization">
        <label for="office-name">Nome do escritório ou responsável</label>
        <input id="office-name" v-model="name" autocomplete="organization" placeholder="Ex.: Escritório Silva" maxlength="160" required />
        <button class="button primary create-space" type="submit" :disabled="saving || restoring || !name.trim()">
          {{ saving ? 'Criando…' : 'Criar espaço local' }}
        </button>
      </form>
      <div class="onboarding-restore">
        <span>Já tem um backup?</span>
        <button type="button" :disabled="saving || restoring" @click="restoreBackup">
          {{ restoring ? 'Verificando backup…' : 'Restaurar backup' }}
        </button>
      </div>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <p class="onboarding-local">Dados neste dispositivo</p>
    </section>
  </main>
</template>

<style scoped>
.onboarding-shell {
  display: flex;
  align-items: center;
  min-height: var(--app-content-height);
  padding: 52px clamp(27px, 8.5vw, 155px);
  color: #e9eef7;
  background: linear-gradient(90deg, #111c2ef5 0%, #111c2ee8 24%, #111c2eb8 38%, #111c2e4d 61%, #111c2e0b 81%),
    url('../../assets/onboarding-hall.webp') center / cover no-repeat #111c2e;
}
.onboarding-content { width: min(100%, 378px); }
.onboarding-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 27px; font-weight: 700; }
.onboarding-brand img { flex: none; }
h1 { margin: 0 0 12px; color: #f5f7fb; font-size: clamp(36px, 4.5vw, 56px); font-weight: 750; line-height: 1.08; letter-spacing: -.045em; }
.onboarding-intro { max-width: 350px; margin: 0 0 27px; color: #dce5f3; font-size: 15px; line-height: 1.6; }
.onboarding-form { display: grid; gap: 8px; }
.onboarding-form label { font-size: 13px; font-weight: 650; }
.onboarding-form input {
  min-height: 48px;
  padding-inline: 13px;
  border-color: #d6deeb80;
  color: #f5f7fb;
  background: #111c2e96;
}
.onboarding-form input::placeholder { color: #b5c1d4; }
.onboarding-form input:focus { border-color: #9aabef; outline-color: #a9baee55; }
.create-space {
  min-height: 47px;
  margin-top: 4px;
  font-size: 14px;
}
.onboarding-restore {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 23px;
  padding-top: 17px;
  border-top: 1px solid #dce5f34d;
  color: #dce5f3;
  font-size: 13px;
}
.onboarding-restore button {
  padding: 3px 0;
  border: 0;
  color: #d2ddff;
  background: transparent;
  font-size: inherit;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}
.onboarding-restore button:disabled { opacity: .65; cursor: not-allowed; }
button:focus-visible { outline: 2px solid #a9baee; outline-offset: 3px; }
.onboarding-local { display: flex; align-items: center; gap: 8px; margin: 17px 0 0; color: #a8b9d0; font-size: 12px; }
.onboarding-local::before { width: 6px; height: 6px; border-radius: 50%; background: #43bf91; content: ''; }
@media (max-width: 650px) {
  .onboarding-shell {
    align-items: flex-end;
    justify-content: center;
    padding: 44px 24px;
    background-image: linear-gradient(0deg, #111c2ef7 0%, #111c2ee8 44%, #111c2eab 70%, #111c2e26 100%),
      url('../../assets/onboarding-hall.webp');
    background-position: 65% center;
  }
  .onboarding-brand { margin-bottom: 19px; }
  .onboarding-intro { margin-bottom: 20px; }
}
@media (forced-colors: active) {
  .onboarding-shell { background: Canvas; }
  .onboarding-shell :is(h1, p, label, span) { color: CanvasText; }
}
</style>
