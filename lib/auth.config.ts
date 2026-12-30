import type { NextAuthConfig } from 'next-auth'

export const authConfig: NextAuthConfig = {
  providers: [],
  trustHost: true,
  pages: { signIn: '/login', error: '/login' },
  session: { strategy: 'jwt', maxAge: 30 * 86400 },
  callbacks: {
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname
      const owner = !!auth?.user?.id
      if (path === '/login') return owner ? Response.redirect(new URL('/', request.url)) : true
      if (owner) return true
      if (path.startsWith('/api/')) return Response.json({ error: 'Unauthorized' }, { status: 401 })
      return Response.redirect(new URL('/login', request.url))
    },
  },
}
