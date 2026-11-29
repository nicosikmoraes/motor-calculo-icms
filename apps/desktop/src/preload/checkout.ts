import { contextBridge, ipcRenderer } from 'electron'
import type { CardCheckoutContext, CardCheckoutResult, CheckoutApi } from '@motor/contracts'

// Só tipos de @motor/contracts aqui. Um import em tempo de execução faria o build separar o código
// compartilhado com o preload principal num chunk, e preload com sandbox não carrega arquivos relativos:
// o app inteiro abriria em branco. Os nomes batem com CHECKOUT_CHANNELS (o teste do preload confere).
const CHECKOUT_CHANNELS = { CONTEXT: 'checkout:context', SUBMIT: 'checkout:submit' } as const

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
