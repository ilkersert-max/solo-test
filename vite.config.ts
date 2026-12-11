import { defineConfig } from 'vite'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths()],
  server: {
    // Android build outputs and test artifacts must not trigger HMR/watcher churn.
    watch: {
      ignored: ['**/android/**', '**/playwright-report/**', '**/test-results/**'],
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Make sure pixi.js is not bundled separately, but used as external
        manualChunks: {}
      }
    }
  }
})