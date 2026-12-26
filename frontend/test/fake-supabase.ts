// A throwaway Postgres in memory with the real migrations applied.
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const supabaseFolder = join(import.meta.dirname, '..', '..', 'supabase')

export async function startDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } })
  // The parts of Supabase the migrations rely on, including its broad default grants.
  // Our project gives service_role nothing by default, so a migration has to grant what the server functions use.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema extensions; create extension pgcrypto schema extensions;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `)
  const migrations = join(supabaseFolder, 'migrations')
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(join(migrations, file), 'utf8'))

  /** Runs one statement the way Supabase does for a signed-in person, or for a visitor when `userId` is null. */
  function as<T>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
    return db.transaction(async (tx: Transaction) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId })])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })
  }
  /** Calls a database function the way our server functions do, as service_role. */
  function rpc(name: string, args: Record<string, unknown>): Promise<any> {
    const names = Object.keys(args)
    return db.transaction(async (tx: Transaction) => {
      await tx.exec('set local role service_role')
      const call = names.map((key, i) => `${key} => $${i + 1}`).join(', ')
      return (await tx.query<{ result: unknown }>(`select public.${name}(${call}) as result`, Object.values(args))).rows[0]!.result
    })
  }
  return { db, as, rpc }
}
