import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types.ts'

const url: string = import.meta.env.VITE_SUPABASE_URL ?? ''
const key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''

if (!url || !key) {
  throw new Error('Fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local, then restart.')
}

if (new URL(url).pathname !== '/') {
  throw new Error('VITE_SUPABASE_URL should end in .supabase.co, with nothing after it.')
}

// Everything in a VITE_ variable ends up in the browser. A secret key there would open the whole database to anyone.
if (key.startsWith('sb_secret_')) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key, and replace the secret one in Supabase.')
}

// Links in our emails bring people back with details after the #. Supabase clears them once it has signed the person in, so read them first.
const link = new URLSearchParams(window.location.hash.slice(1))
export const openedLink = { newPassword: link.get('type') === 'recovery', failed: link.has('error_code') }

export const supabase = createClient<Database>(url, key)
