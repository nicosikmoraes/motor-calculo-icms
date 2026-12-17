<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{ label: string; icon: string; hideIndicator?: boolean; options: readonly { value: string; label: string }[] }>()
const value = defineModel<string>({ required: true })
</script>

<template>
  <label class="pavilion-select">
    <span class="select-label">{{ label }}</span>
    <span class="select-field" :class="{ 'select-field--quiet': hideIndicator }">
      <span class="select-icon"><AppIcon :name="icon" /></span>
      <select v-model="value">
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
    </span>
  </label>
</template>

<style scoped>
.pavilion-select { display: grid; min-width: 0; gap: 5px; }
.select-label { padding-left: 2px; color: #536581; font-size: 12px; font-weight: 650; }
.select-field { position: relative; min-width: 0; }
.select-icon { position: absolute; inset: 8px auto auto 9px; display: grid; place-items: center; width: 29px; height: 29px; border-radius: 7px; background: white; color: #3e56bc; pointer-events: none; }
.select-icon .app-icon { width: 16px; height: 16px; }
.select-field select { width: 100%; min-width: 0; min-height: 45px; padding: 8px 12px 8px 47px; border: 1px solid #cdd9ed; border-radius: 10px; background: #eaf0fb; color: #25395c; font-size: 13px; font-weight: 650; text-overflow: ellipsis; cursor: pointer; }
.select-field select:hover, .select-field select:open { border-color: #8399e4; background-color: #edf2ff; }
.select-field select:focus-visible { outline: 2px solid #536edc; outline-offset: 2px; }

.select-field--quiet select { appearance: none; }

@supports (appearance: base-select) {
  .select-field select, .select-field select::picker(select) { appearance: base-select; }
  .select-field select::picker-icon { margin-left: auto; color: #4964b3; transition: rotate .18s ease; }
  .select-field--quiet select::picker-icon { display: none; }
  .select-field select:open::picker-icon { rotate: 180deg; }
  .select-field select::picker(select) { margin-block: 6px; max-height: min(280px, 48vh); padding: 5px; border: 1px solid #cdd9ed; border-radius: 12px; background: #fff; color: #24375a; box-shadow: 0 12px 28px #182f6040; }
  .select-field option { display: flex; align-items: start; justify-content: space-between; gap: 8px; padding: 9px 10px; border-radius: 7px; white-space: normal; overflow-wrap: anywhere; }
  .select-field option:hover, .select-field option:focus-visible { background: #f1f5ff; outline-color: #7088e4; }
  .select-field option:checked { background: #eaf0ff; color: #344cba; font-weight: 650; }
  .select-field option::checkmark { order: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .select-field select::picker-icon { transition: none; }
}
</style>
