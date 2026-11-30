<script setup lang="ts">
import type { DocumentPurchaseDecision, FiscalDocumentSummary } from '@motor/contracts'

defineProps<{ review: NonNullable<FiscalDocumentSummary['purchaseReview']>; disabled: boolean }>()
const emit = defineEmits<{ decide: [decision: DocumentPurchaseDecision] }>()
</script>

<template>
  <div class="purchase-review">
    <div>
      <strong>{{ review.decision === 'RESALE' ? 'Revenda' : review.decision === 'OTHER' ? 'Outro tipo · sem cálculo' : 'Esta nota é para revenda?' }}</strong>
      <p v-if="!review.decision && review.xmlFinalConsumerIndicator === '1'">O XML indica consumidor final.</p>
    </div>
    <div v-if="review.editable" class="purchase-actions" role="group" aria-label="Destinação da nota">
      <button type="button" class="button primary" :disabled="disabled || review.decision === 'RESALE'" @click="emit('decide', 'RESALE')">Revenda</button>
      <button type="button" class="button secondary" :disabled="disabled || review.decision === 'OTHER'" @click="emit('decide', 'OTHER')">Outro tipo</button>
    </div>
  </div>
</template>

<style scoped>
.purchase-review { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border: 1px solid #e2e8f1; border-radius: 10px; background: #f8faff; }
.purchase-review strong { display: block; color: #243652; font-size: 14px; }
.purchase-review p { margin: 4px 0 0; color: #52647f; font-size: 13px; }
.purchase-actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
