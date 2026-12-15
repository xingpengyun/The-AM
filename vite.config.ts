import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxyTarget = (env.VITE_PROXY_TARGET || 'http://127.0.0.1:3001')
    .trim()
    .replace(/\/+$/, '')

  return {
    base: mode === 'learner' ? './' : '/',
    plugins: [react(), tailwindcss()],
    /* 把 HDRI 当静态资源处理，import 得到 URL */
    assetsInclude: ['**/*.hdr'],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      port: 5173,
      host: '127.0.0.1',
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: true
        }
      }
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            echarts: ['echarts'],
            leaflet: ['leaflet'],
            motion: ['motion']
          }
        }
      }
    }
  }
})
