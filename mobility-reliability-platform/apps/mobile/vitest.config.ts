import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Metro selects .native in the shipping app; let App call-site tests do the same.
    alias: [{ find: /^.*\/firebaseRuntime$/, replacement: new URL('./src/product/firebaseRuntime.native.ts', import.meta.url).pathname }],
  },
});
