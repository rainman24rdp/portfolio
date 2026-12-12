import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    proxy: loadEnv(mode, import.meta.dirname).VITE_SUPABASE_URL === '/supabase' ? {
      '^/supabase/(auth|rest|storage)/v1/': {
        target: 'http://127.0.0.1:54321',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/supabase/, ''),
      },
    } : undefined,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
  },
}))
