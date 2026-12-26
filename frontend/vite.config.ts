import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The rules the browser shares with the practice function live outside this folder.
  server: { fs: { allow: ['.', '../supabase/functions/practice'] } },
})
