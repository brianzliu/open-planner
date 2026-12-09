import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The marketing site. `npm run build:site` builds the planner into dist-site/app first.
// The demos on the page import the planner's own components from ../src.
export default defineConfig({
  root: 'site',
  base: './',
  envDir: '..',
  plugins: [react()],
  server: { port: 5174, strictPort: true, fs: { allow: ['..'] } },
  build: { outDir: '../dist-site', emptyOutDir: false },
})
