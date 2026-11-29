import { randomUUID } from 'node:crypto'
import { CHECKOUT_CHANNELS, IPC_CHANNELS } from '@motor/contracts'
import { app, ipcMain, type BrowserWindow } from 'electron'
import { openCheckoutWindow } from '../bootstrap/checkout-window'
import { SIGNED_OUT_MESSAGE } from '../modules/accounts/adapters/http/api-session'
import { createMercadoPagoClient } from '../modules/donations/adapters/http/mercado-pago-client'
import { createCardCheckout } from '../modules/donations/application/card-checkout'
import { createCheckoutRegistry } from '../modules/donations/application/checkout-registry'
import { createApiSession } from '../modules/accounts/adapters/http/api-session'
import { donationApiBaseUrl } from '../modules/accounts/adapters/http/api-availability'
import { createDonationsClient } from '../modules/donations/adapters/http/donations-client'
import { createVersionedRuleUseCases } from '../modules/fiscal/adapters/sqlite/versioned-rules'
import { createRegistrationUseCases } from '../modules/registrations/adapters/sqlite-registrations'
import { activeDatabase } from '../platform/sqlite/database-runtime'
import { registerAccountRoutes } from './controllers/accounts/accounts-controller'
import { registerBackupHandlers } from './controllers/backup/backup-controller'
import { registerBatchCreateHandler } from './controllers/batches/batch-import-controller'
import { registerBatchInspectionHandlers } from './controllers/batches/batch-inspection-controller'
import { registerBatchOperationRoutes } from './controllers/batches/batch-operation-controller'
import { registerBatchQueryHandlers } from './controllers/batches/batch-query-controller'
import { registerBatchReassessmentHandler } from './controllers/batches/batch-reassessment-controller'
import { registerDonationRoutes } from './controllers/donations/donations-controller'
import { registerConflictResolutionHandlers } from './controllers/fiscal/conflict-resolution-controller'
import { registerDocumentReviewHandlers } from './controllers/fiscal/document-review-controller'
import { registerItemFiscalHandlers } from './controllers/fiscal/item-fiscal-controller'
import { registerFiscalRuleRoutes } from './controllers/fiscal/rules-controller'
import { registerInterchangeHandlers } from './controllers/interchange/interchange-controller'
import { registerRegistrationRoutes } from './controllers/registrations/registrations-controller'
import { registerReportHandlers } from './controllers/reports/reports-controller'
import { createIpcRouteRegistry } from './route-registry'

/** Liga os controllers ao Electron e confere a cobertura do contrato antes de abrir a janela. */
export async function registerIpcRoutes(onSessionExpired: () => void,
  windows: { runtimeDirectory: string; parent: () => BrowserWindow | undefined } = { runtimeDirectory: '', parent: () => undefined }): Promise<void> {
  const { register, assertComplete } = createIpcRouteRegistry((channel, handler) => ipcMain.handle(channel, handler))
  const session = createApiSession({ baseUrl: donationApiBaseUrl, onExpired: onSessionExpired })

  registerAccountRoutes(register, session)
  const cardClient = createMercadoPagoClient(session)
  const checkouts = createCheckoutRegistry()
  // Os canais do checkout ficam fora do contrato da janela principal e só respondem à janela isolada que os abriu.
  ipcMain.handle(CHECKOUT_CHANNELS.CONTEXT, (event) => checkouts.forSender(event.sender.id).context())
  ipcMain.handle(CHECKOUT_CHANNELS.SUBMIT, (event, raw: unknown) => checkouts.forSender(event.sender.id).submit(raw))
  const openCheckout = (orderId: string, intent: string) => {
    const email = session.current()?.email
    if (!email) throw new Error(SIGNED_OUT_MESSAGE)
    const checkout = createCardCheckout({ client: cardClient, orderId, intent, email, newOperationKey: () => randomUUID() })
    const window = openCheckoutWindow(windows.runtimeDirectory, windows.parent())
    const senderId = window.webContents.id
    checkouts.add(senderId, checkout)
    return new Promise((resolve) => {
      window.once('closed', () => {
        checkouts.remove(senderId)
        resolve(cardClient.getOrder(orderId, intent).catch(() => null))
      })
    })
  }
  registerDonationRoutes(register, createDonationsClient(session), { client: cardClient, openCheckout })
  registerBatchOperationRoutes(register)
  register(IPC_CHANNELS.APP_VERSION, () => app.getVersion())
  registerRegistrationRoutes(register, () => createRegistrationUseCases(activeDatabase()))
  registerFiscalRuleRoutes(register, () => createVersionedRuleUseCases(activeDatabase()))
  registerInterchangeHandlers(register)
  registerBatchInspectionHandlers(register)
  registerBatchCreateHandler(register)
  registerBatchQueryHandlers(register)
  registerBatchReassessmentHandler(register)
  registerItemFiscalHandlers(register)
  registerDocumentReviewHandlers(register)
  registerConflictResolutionHandlers(register)
  registerReportHandlers(register)
  await registerBackupHandlers(register)
  assertComplete()
}
