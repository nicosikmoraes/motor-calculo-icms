import { join } from 'node:path'
import { BrowserWindow } from 'electron'

/**
 * Janela isolada do checkout. Ela carrega o SDK do Mercado Pago, então:
 * - preload próprio (só contexto, envio e fechar) e sessão própria, sem cookies nem storage da janela principal;
 * - sandbox e contextIsolation, sem Node;
 * - sem popups nem navegação: o formulário vive em iframes do gateway dentro desta página.
 */
export function openCheckoutWindow(runtimeDirectory: string, parent: BrowserWindow | undefined): BrowserWindow {
  const window = new BrowserWindow({
    ...(parent ? { parent, modal: true } : {}), width: 520, height: 760, minWidth: 420, minHeight: 600,
    show: false, autoHideMenuBar: true, backgroundColor: '#f4f1e8', title: 'Pagar com cartão',
    webPreferences: {
      preload: join(runtimeDirectory, '../preload/checkout.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      partition: 'checkout-mercado-pago',
    },
  })
  // Script de terceiro no frame principal: nenhuma permissão (câmera, microfone, notificações, área de transferência...).
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  window.webContents.session.setPermissionCheckHandler(() => false)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.once('ready-to-show', () => window.show())

  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(new URL('checkout.html', `${process.env.ELECTRON_RENDERER_URL}/`).toString())
  else void window.loadFile(join(runtimeDirectory, '../renderer/checkout.html'))
  return window
}
