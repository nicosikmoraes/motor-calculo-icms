import { describe, expect, it, vi } from 'vitest'
import { createCheckoutRegistry } from '../src/main/modules/donations/application/checkout-registry'

describe('registro das janelas de checkout', () => {
  it('cada sessão só responde à janela dela; a janela principal (ou qualquer outra) é recusada', async () => {
    const registry = createCheckoutRegistry()
    const session = { context: vi.fn(async () => ({ publicKey: 'TEST-public', email: 'a@b.c', amount: '25.00' })), submit: vi.fn() }
    registry.add(42, session)

    await expect(registry.forSender(42).context()).resolves.toMatchObject({ publicKey: 'TEST-public' })
    expect(() => registry.forSender(1)).toThrow('Esta janela não pode pagar pedidos.')
  })

  it('fechar a janela encerra a sessão', () => {
    const registry = createCheckoutRegistry()
    registry.add(42, { context: vi.fn(), submit: vi.fn() })
    registry.remove(42)
    expect(() => registry.forSender(42)).toThrow('Esta janela não pode pagar pedidos.')
  })
})
