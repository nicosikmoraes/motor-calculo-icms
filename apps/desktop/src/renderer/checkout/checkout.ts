import type { CardCheckoutContext, CardCheckoutResult } from '@motor/contracts'

/**
 * Janela isolada do checkout (US13). Monta o Card Payment Brick do Mercado Pago e envia ao processo
 * main só o que ele devolve: token, bandeira, emissor e CPF. Nenhum valor sai daqui; o servidor cobra
 * o valor gravado no pedido. A tela só mostra o que o servidor respondeu.
 */

type BrickController = { unmount(): void }
type BrickFormData = { token: string; payment_method_id: string; issuer_id?: string | number; payer?: { identification?: { type: string; number: string } } }
declare const MercadoPago: new (publicKey: string, options: { locale: string }) => {
  bricks(): { create(kind: 'cardPayment', containerId: string, settings: unknown): Promise<BrickController> }
}

const statusBox = document.getElementById('status') as HTMLParagraphElement
const closeButton = document.getElementById('close') as HTMLButtonElement
let brick: BrickController | undefined

function show(state: CardCheckoutResult['state'] | 'erro', message: string): void {
  statusBox.hidden = false
  statusBox.dataset.state = state
  statusBox.textContent = message
}

async function mountBrick(context: CardCheckoutContext): Promise<void> {
  brick?.unmount()
  const mp = new MercadoPago(context.publicKey, { locale: 'pt-BR' })
  brick = await mp.bricks().create('cardPayment', 'card-brick', {
    // amount é só para exibir; payer.email da conta faz o campo de e-mail sumir do formulário.
    initialization: { amount: Number(context.amount), payer: { email: context.email } },
    customization: { paymentMethods: { maxInstallments: 1, minInstallments: 1 } },
    callbacks: {
      onReady: () => undefined,
      onError: () => show('erro', 'O formulário do cartão não carregou. Feche e tente de novo.'),
      onSubmit: async (data: BrickFormData) => {
        let result: CardCheckoutResult
        try {
          result = await window.checkoutApi.submit({
            token: data.token, payment_method_id: data.payment_method_id,
            ...(data.issuer_id === undefined ? {} : { issuer_id: String(data.issuer_id) }),
            identification: { type: 'CPF', number: data.payer?.identification?.number ?? '' },
          })
        } catch (cause) {
          show('erro', cause instanceof Error ? cause.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Não foi possível pagar agora.')
          return
        }
        show(result.state, result.message)
        if (result.done) {
          brick?.unmount()
          closeButton.hidden = false
          closeButton.focus()
        } else {
          // O token do cartão vale uma vez: para tentar de novo, o formulário é montado outra vez.
          await mountBrick(context)
        }
      },
    },
  })
}

closeButton.addEventListener('click', () => window.checkoutApi.close())

void (async () => {
  try {
    const context = await window.checkoutApi.context()
    ;(document.getElementById('amount') as HTMLElement).textContent =
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(context.amount))
    await mountBrick(context)
  } catch (cause) {
    show('erro', cause instanceof Error ? cause.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'O pagamento por cartão está indisponível agora.')
    closeButton.hidden = false
  }
})()
