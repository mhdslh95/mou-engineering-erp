import { resolve } from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
export default defineConfig({
  plugins: [react()],
  // The shared contract package ships CommonJS from `dist`; the web bundle resolves it to the
  // TypeScript source instead so value exports (the permission catalog) tree-shake correctly and
  // the UI always sees the same catalog the API validates against.
  resolve: { alias: { '@mou/contracts': resolve(__dirname, '../../packages/contracts/src/index.ts') } },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test-setup.ts' },
});
