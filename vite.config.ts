import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: '/', // Domínio próprio (lapoli.eduardoaholmer.dev) serve o app na raiz
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon-96x96.png', 'apple-touch-icon.png', 'logo.jpg'],
      manifest: {
        name: 'LaPoli - Gestão de Crochê',
        short_name: 'LaPoli',
        description: 'Sistema de gestão para produtos artesanais de crochê',
        theme_color: '#C97B5F',
        background_color: '#FAF8F5',
        display: 'standalone',
        // 'any': o tablet deitado também funciona com o app instalado (antes travava em pé)
        orientation: 'any',
        start_url: '/',
        lang: 'pt-BR',
        // "Compartilhar" do Instagram, TikTok e galeria (Android, app instalado): vira uma referência
        share_target: {
          action: '/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [{ name: 'media', accept: ['video/*', 'image/*', 'application/pdf'] }]
          }
        },
        // ícones gerados a partir do logo.jpg; o "maskable" tem margem para o recorte redondo do Android
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,jpg}'],
        // recebe o que é compartilhado com o app (ver public/share-target.js)
        importScripts: ['share-target.js'],
        // o leitor de PDF (pdf.js) tem ~1,3 MB: entra no cache para abrir PDFs sem internet
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Cache Google Fonts para funcionar offline
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 ano
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 ano
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
})
