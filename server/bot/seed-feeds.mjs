// One-off script: replace every user's RSS sources with the default Liverpool feeds.
// Usage: node server/bot/seed-feeds.mjs
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import { DEFAULT_FEEDS } from './news.mjs'

const { Pool } = pg
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
	const users = await prisma.user.findMany({ select: { id: true, email: true } })

	if (users.length === 0) {
		console.log('⚠️ No users found in the database. Nothing to seed.')
		return
	}

	for (const user of users) {
		await prisma.rssSource.deleteMany({ where: { userId: user.id } })
		await prisma.rssSource.createMany({
			data: DEFAULT_FEEDS.map(f => ({ userId: user.id, name: f.name, url: f.url, isActive: true })),
		})
		console.log(`✅ Seeded ${DEFAULT_FEEDS.length} feeds for ${user.email ?? user.id}`)
	}
}

main()
	.catch((err) => {
		console.error('❌ Seed failed:', err.message)
		process.exitCode = 1
	})
	.finally(async () => {
		await prisma.$disconnect()
	})
