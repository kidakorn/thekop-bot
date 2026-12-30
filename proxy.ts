// Next.js 16 Node runtime supports the same database-backed JWT checks as API handlers.
export { auth as proxy } from './lib/auth'

export const config = {
  matcher: ['/((?!api/auth/|api/cron$|r/|_next/|favicon.ico|brand.png).*)'],
}
