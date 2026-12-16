import { join } from 'node:path'
import { BrowserWindow } from 'electron'

export function createWindowManager(runtimeDirectory: string, icon: string) {
  let currentWindow: BrowserWindow | undefined

  function open(): void {
    if (currentWindow && !currentWindow.isDestroyed()) {
      currentWindow.show()
      currentWindow.focus()
      return
    }

    const isWindows = process.platform === 'win32'
    const window = new BrowserWindow({
      icon, width: 1280, height: 800, minWidth: 960, minHeight: 640,
      show: true, backgroundColor: '#f4f1e8',
      ...(isWindows ? {
        titleBarStyle: 'hidden',
        titleBarOverlay: { color: '#121e32', symbolColor: '#eef3fb', height: 38 },
        accentColor: false,
        autoHideMenuBar: true,
      } : {}),
      webPreferences: {
        preload: join(runtimeDirectory, '../preload/index.cjs'),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
      },
    })
    if (isWindows) window.removeMenu()
    currentWindow = window
    window.on('closed', () => {
      if (currentWindow === window) currentWindow = undefined
    })

    if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
    else void window.loadFile(join(runtimeDirectory, '../renderer/index.html'))
  }

  return { open, current: () => currentWindow }
}
