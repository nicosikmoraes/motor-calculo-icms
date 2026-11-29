import { contextBridge, ipcRenderer } from 'electron'
import { CHECKOUT_CHANNELS, type CardCheckoutContext, type CardCheckoutResult, type CheckoutApi } from '@motor/contracts'

/**
 * Preload exclusivo da janela de checkout. Ela carrega o script do Mercado Pago, então não recebe
 * nada da ponte fiscal: só pede o contexto do formulário, envia o token do cartão e se fecha.
 */
const checkoutApi: CheckoutApi = {
  context: () => ipcRenderer.invoke(CHECKOUT_CHANNELS.CONTEXT) as Promise<CardCheckoutContext>,
  submit: (card) => ipcRenderer.invoke(CHECKOUT_CHANNELS.SUBMIT, {
    token: card.token,
    payment_method_id: card.payment_method_id,
    ...(card.issuer_id ? { issuer_id: String(card.issuer_id) } : {}),
    identification: { type: card.identification?.type, number: card.identification?.number },
  }) as Promise<CardCheckoutResult>,
  close: () => window.close(),
}

contextBridge.exposeInMainWorld('checkoutApi', checkoutApi)
