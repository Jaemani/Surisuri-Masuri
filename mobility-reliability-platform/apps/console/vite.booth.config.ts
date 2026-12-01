import { defineConfig } from 'vite'

// Do not load local credentials or the local Firebase projection plugin.
export default defineConfig({
  envDir: false,
  define: { 'import.meta.env.VITE_OPERATIONS_SOURCE': JSON.stringify('demo') },
  plugins: [{
    name: 'booth-entry',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('/src/main.tsx', '/src/booth.tsx'),
    },
  }],
  build: { outDir: 'dist/booth', sourcemap: false },
})
