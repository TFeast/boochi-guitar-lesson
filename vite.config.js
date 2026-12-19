import { defineConfig } from 'vite'

// Relative base so the built folder can be opened from a subpath (GitHub Pages)
// as well as a domain root. The daily build keeps sample audio on disk as files
// rather than base64, which keeps the parser bundle small enough to read.
//
// `--mode single` is the opposite trade: one self-contained page, so every
// sample becomes a data URI and nothing is copied out of public/. The model and
// the tab data are pasted in afterwards by tools/bundle-single.mjs, because a
// file:// page cannot fetch its sibling files.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    publicDir: single ? false : 'public',
    build: {
      target: 'es2022',
      assetsInlineLimit: single ? Infinity : 0,
      chunkSizeWarningLimit: 1200,
      outDir: single ? 'dist-single' : 'dist',
      rollupOptions: single ? { output: { inlineDynamicImports: true } } : {}
    },
    server: { host: true, port: 5173 },
    preview: { host: true }
  }
})
