import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: {
    // Telegram WebView на старых iOS/Android
    target: ['es2020', 'safari14', 'chrome87'],
    assetsInlineLimit: 0,
  },
  server: { host: true, port: 5173 },
})
