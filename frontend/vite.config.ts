import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The licences of the software in the bundle, linked from the credits page.
  build: { license: { fileName: 'licences/software.txt' } },
  // The logo, and the rules the browser shares with the practice function, live outside this folder.
  server: { fs: { allow: ['.', '../brand', '../supabase/functions/practice'] } },
})
