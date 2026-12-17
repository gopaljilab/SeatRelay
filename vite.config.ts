import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const backendUrl = process.env.AMPLIFY_BACKEND_URL ?? ''
const parsedBackend = backendUrl ? new URL(backendUrl) : undefined
if (parsedBackend) {
  const localHttp = parsedBackend.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsedBackend.hostname)
  if (parsedBackend.username || parsedBackend.password || (parsedBackend.protocol !== 'https:' && !localHttp)) {
    throw new Error('Configure an HTTPS Amplify backend URL or the loopback Gen 3 URL.')
  }
}
const backendOrigin = parsedBackend?.origin
const browserHeaders = {
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
}
const contentPolicy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: blob:", "media-src 'self' blob:", `connect-src 'self'${backendOrigin ? ` ${backendOrigin}` : ''}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'self'",
].join('; ')

// The generated HTML carries its resource policy on static hosting too.
const resourcePolicy: Plugin = {
  name: 'seatrelay-resource-policy',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentPolicy }, injectTo: 'head-prepend' }],
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), resourcePolicy],
  server: {
    headers: browserHeaders,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/.secrets/**',
        '**/amplify.local.json',
        '**/.playwright-cli/**',
        '**/output/**',
        '**/playwright-report/**',
        '**/test-results/**',
      ],
    },
    watch: { ignored: ['**/output/playwright/**', '**/.playwright-cli/**'] },
  },
  preview: { headers: { ...browserHeaders, 'Content-Security-Policy': `${contentPolicy}; frame-ancestors 'none'` } },
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(backendUrl),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
    ),
  },
})
