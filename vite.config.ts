import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API_TARGET = process.env.VITE_API_TARGET || 'https://lowb.cc'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5185,
    proxy: {
      '/api/v1/public': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
      },
      '/sitemap.xml': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: () => '/api/v1/public/sitemap.xml',
      },
      '/sitemaps': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => `/api/v1/public${path}`,
      },
      '/robots.txt': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: () => '/api/v1/public/robots.txt',
      },
      '/llms.txt': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: () => '/api/v1/public/llms.txt',
      },
      '/llms-full.txt': {
        target: API_TARGET,
        changeOrigin: true,
        secure: true,
        rewrite: () => '/api/v1/public/llms-full.txt',
      },
    },
  },
})
