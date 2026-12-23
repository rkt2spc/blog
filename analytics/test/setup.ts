import { applyD1Migrations, type D1Migration } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeEach, inject } from 'vitest'

declare module 'vitest' {
  interface ProvidedContext {
    migrations: D1Migration[]
  }
}

beforeEach(async () => {
  await applyD1Migrations(env.DB, inject('migrations'))
  await env.DB.batch([env.DB.prepare('DELETE FROM views'), env.DB.prepare('DELETE FROM salts')])
})
