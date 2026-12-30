import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { ownerId } from './owner.mjs'
import { prisma } from '@/lib/db'
import { authConfig } from './auth.config'

declare module 'next-auth' {
  interface User { adminVersion?: string }
}

function fingerprint(id: string, username: string, password: string, secret: string) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['admin-session-v1', id, username, password]))
    .digest()
}

function credentials(id: string) {
  const { ADMIN_USERNAME, ADMIN_PASSWORD, NEXTAUTH_SECRET } = process.env
  if (!ADMIN_USERNAME?.trim() || !ADMIN_PASSWORD?.trim() || !NEXTAUTH_SECRET) return null
  return {
    username: ADMIN_USERNAME,
    version: fingerprint(id, ADMIN_USERNAME, ADMIN_PASSWORD, NEXTAUTH_SECRET),
    secret: NEXTAUTH_SECRET,
  }
}

// Reserve an attempt atomically across all app instances before running bcrypt.
async function reserveAttempt(key: string) {
  const rows = await prisma.$queryRaw<{value:string}[]>`
    INSERT INTO settings ("key", "value") VALUES (${key}, '1')
    ON CONFLICT ("key") DO UPDATE SET "value" = (settings.value::int + 1)::text
    WHERE settings.value::int < 5 RETURNING value`
  return rows.length === 1
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [Credentials({
    credentials: { username: { type: 'text' }, password: { type: 'password' } },
    async authorize({ username, password }) {
      if (typeof username !== 'string' || typeof password !== 'string' ||
          !username || !password || username !== process.env.ADMIN_USERNAME) return null
      const id = await ownerId(prisma)
      if (!id) return null
      const config = credentials(id)
      if (!config) return null
      const key = 'login:' + id + ':' + Math.floor(Date.now() / 600000)
      if (!await reserveAttempt(key)) return null
      const supplied = fingerprint(id, username, password, config.secret)
      if (!timingSafeEqual(supplied, config.version)) return null
      await prisma.setting.deleteMany({ where: { key: { startsWith: 'login:' + id + ':' } } })
      return { id, name: config.username, adminVersion: config.version.toString('hex') }
    },
  })],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) token.adminVersion = user.adminVersion
      if (!token.sub || !token.adminVersion ||
          token.adminVersion !== credentials(token.sub)?.version.toString('hex') ||
          token.sub !== await ownerId(prisma)) return null
      return token
    },
    async session({ session, token }) {
      session.user.id = token.sub!
      return session
    },
  },
})
