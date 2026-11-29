/// <reference types="vite/client" />

import type { CheckoutApi, DesktopApi } from '@motor/contracts'

declare global {
  interface Window {
    desktopApi: DesktopApi
    /** Só existe na janela isolada do checkout (preload/checkout.ts). */
    checkoutApi: CheckoutApi
  }
}

export {}
