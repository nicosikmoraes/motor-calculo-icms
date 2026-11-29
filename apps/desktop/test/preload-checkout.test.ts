import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { CHECKOUT_CHANNELS, type CheckoutApi } from '@motor/contracts'

const bridge = vi.hoisted(() => ({
  exposed: new Map<string, unknown>(),
  invoke: vi.fn().mockResolvedValue({ state: 'pago', message: 'ok', done: true }),
}))
vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: (name: string, api: unknown) => { bridge.exposed.set(name, api) } },
  ipcRenderer: { invoke: bridge.invoke },
}))
vi.stubGlobal('window', { close: vi.fn() })
import '../src/preload/checkout'

it('a janela do checkout recebe só três funções, e nenhuma da ponte fiscal', () => {
  expect([...bridge.exposed.keys()]).toEqual(['checkoutApi'])
  expect(Object.keys(bridge.exposed.get('checkoutApi') as object).sort()).toEqual(['close', 'context', 'submit'])
})

it('o envio leva só os campos do cartão, em dados clonáveis, sem valor', async () => {
  const api = bridge.exposed.get('checkoutApi') as CheckoutApi
  await api.submit({ token: 'tok', payment_method_id: 'visa', issuer_id: '310', identification: { type: 'CPF', number: '12345678909' },
    transaction_amount: 0.01 } as never)
  expect(bridge.invoke).toHaveBeenLastCalledWith(CHECKOUT_CHANNELS.SUBMIT,
    { token: 'tok', payment_method_id: 'visa', issuer_id: '310', identification: { type: 'CPF', number: '12345678909' } })
  expect(() => structuredClone(bridge.invoke.mock.lastCall![1])).not.toThrow()
})

it('o preload do checkout só importa tipos de @motor/contracts (senão o build quebra o preload principal)', () => {
  const source = readFileSync(new URL('../src/preload/checkout.ts', import.meta.url), 'utf8')
  const contractImports = [...source.matchAll(/^import\s+(type\s+)?[^\n]*from '@motor\/contracts'/gm)]
  expect(contractImports.length).toBeGreaterThan(0)
  expect(contractImports.every((match) => match[1])).toBe(true)
})
