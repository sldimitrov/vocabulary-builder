// The practice function: finds out who is asking, then hands over to practice.ts.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { BadRequest, handle, type Rpc } from './practice.ts'

// The secret key skips the access rules, so nothing below may act for anyone but the person who was identified.
const secret: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false, autoRefreshToken: false } })

const rpc: Rpc = async (name, args) => {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.message}`)
  return data
}

// Any site may call this, but only with a sign-in token, which other sites can't get.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return reply(405, { error: 'Use POST' })
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer /i, '')
    const { data } = token ? await supabase.auth.getClaims(token) : { data: null }
    if (!data || data.claims.role !== 'authenticated') return reply(401, { error: 'Sign in first' })
    const input = await request.json().catch(() => null)
    return reply(200, await handle(rpc, data.claims.sub, input))
  } catch (error) {
    if (error instanceof BadRequest) return reply(400, { error: error.message })
    console.error(error)
    return reply(500, { error: 'Something went wrong on the server' })
  }
})
