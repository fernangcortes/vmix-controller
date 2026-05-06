import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://host.docker.internal:8088',
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
