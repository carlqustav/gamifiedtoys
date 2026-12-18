import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev server and tests. Production builds go through scripts/build.mjs, which
// builds each product page as one self-contained HTML file.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
