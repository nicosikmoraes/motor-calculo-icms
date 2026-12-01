import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Site estático: o build vira arquivos em dist/, servidos pelo Render (Static Site).
export default defineConfig({
  plugins: [vue()],
  server: { port: 5174, host: '127.0.0.1' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
})
