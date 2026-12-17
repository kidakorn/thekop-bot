// One-off script: delete a user account and ALL associated data by email.
// Cascades to posts, rss sources, page settings, affiliate clicks, accounts, sessions.
// Usage: node server/bot/delete-user.mjs <email>
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const email = process.argv[2]
if (!email) {
	console.error('Usage: node server/bot/delete-user.mjs <email>')
	process.exit(1)
}

const { Pool } = pg
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
	const user = await prisma.user.findUnique({ where: { email } })
	if (!user) {
		console.log(`⚠️ User "${email}" not found. Nothing to delete.`)
		return
	}

	const [posts, feeds, settings, affiliateClicks, accounts, sessions] = await Promise.all([
		prisma.post.count({ where: { userId: user.id } }),
		prisma.rssSource.count({ where: { userId: user.id } }),
		prisma.pageSetting.count({ where: { userId: user.id } }),
		prisma.affiliateClick.count({ where: { userId: user.id } }),
		prisma.account.count({ where: { userId: user.id } }),
		prisma.session.count({ where: { userId: user.id } }),
	])

	console.log(`Deleting "${email}" (id: ${user.id}) with:`)
	console.log(`  posts=${posts} rssSources=${feeds} pageSettings=${settings} affiliateClicks=${affiliateClicks} accounts=${accounts} sessions=${sessions}`)

	await prisma.user.delete({ where: { id: user.id } })

	const remaining = await prisma.user.count()
	console.log(`✅ Deleted user and all associated data (cascade). Remaining users: ${remaining}`)
}

main()
	.catch((err) => {
		console.error('❌ Delete failed:', err.message)
		process.exitCode = 1
	})
	.finally(async () => {
		await prisma.$disconnect()
	})
