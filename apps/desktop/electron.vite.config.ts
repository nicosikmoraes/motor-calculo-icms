import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        external: ['xmllint-wasm'],
        input: {
          index: resolve('src/main/index.ts'),
          'batch-import-worker': resolve('src/main/modules/batches/adapters/worker/batch-import-worker.ts'),
          'report-generator': resolve('src/main/modules/reports/adapters/report-generator.ts'),
        },
        output: { entryFileNames: '[name].js' },
      },
    },
    plugins: [externalizeDepsPlugin({
      exclude: ['exceljs', '@motor/reporting', '@motor/interchange', '@motor/contracts', '@motor/database', '@motor/domain', '@motor/nfe-parser', '@motor/tax-engine'],
    })],
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: ['@motor/contracts'] })],
    build: {
      rollupOptions: {
        // O checkout tem um preload só dele, sem a ponte fiscal.
        input: { index: resolve('src/preload/index.ts'), checkout: resolve('src/preload/checkout.ts') },
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs',
        },
      },
    },
  },
  renderer: {
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
      },
    },
    plugins: [vue()],
    build: {
      rollupOptions: {
        // A página do checkout é uma entrada separada, com CSP própria para os domínios do Mercado Pago.
        input: { index: resolve('src/renderer/index.html'), checkout: resolve('src/renderer/checkout.html') },
      },
    },
  },
})
