// One-off script: rename existing affiliate products to more appealing names.
// Matches by URL so existing links (and their URLs) are preserved.
// Usage: node server/bot/seed-affiliate.mjs
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'

const RENAMES = {
	'https://s.shopee.co.th/2VpQtCRwjm': '☕ แก้วมัคลิเวอร์พูล สะสมคอบอลหงส์แดง',
	'https://s.shopee.co.th/AAFQz3G8zF': '🖼️ โปสเตอร์ลิเวอร์พูล แต่งห้องสายบอล',
	'https://s.shopee.co.th/7KuggXuHdp': '🏟️ ผ้าพื้นหลังโลโก้ลิเวอร์พูล ไลฟ์สด/ถ่ายรูป',
	'https://s.shopee.co.th/7KvFbuMI1C': '👕 เสื้อยืดลิเวอร์พูล ลายพิมพ์ ใส่ได้ทุกวัน',
	'https://s.shopee.co.th/7fY60bjoO3': '👕 เสื้อยืด Klopp ตำนานกุนซือหงส์แดง',
	'https://s.shopee.co.th/20tjGHTLmm': '🔴 เสื้อแข่งลิเวอร์พูล เหย้า 26/27 สไตล์นักเตะ',
	'https://s.shopee.co.th/2BD9Sdi8ll': '🏠 ป้ายเลขที่บ้าน โลโก้ลิเวอร์พูล แต่งบ้าน',
}

const { Pool } = pg
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
	const settings = await prisma.pageSetting.findMany({
		where: { affiliateLinks: { not: null } },
		select: { userId: true, affiliateLinks: true },
	})

	if (settings.length === 0) {
		console.log('⚠️ No page settings with affiliate links found.')
		return
	}

	for (const s of settings) {
		let links
		try {
			links = JSON.parse(s.affiliateLinks)
		} catch {
			continue
		}

		let renamed = 0
		const updated = links.map((l) => {
			if (RENAMES[l.url]) {
				renamed++
				return { ...l, label: RENAMES[l.url] }
			}
			return l
		})

		if (renamed > 0) {
			await prisma.pageSetting.update({
				where: { userId: s.userId },
				data: { affiliateLinks: JSON.stringify(updated) },
			})
			console.log(`✅ Renamed ${renamed} product(s) for user ${s.userId}`)
		} else {
			console.log(`— No matching products for user ${s.userId}`)
		}
	}
}

main()
	.catch((err) => {
		console.error('❌ Rename failed:', err.message)
		process.exitCode = 1
	})
	.finally(async () => {
		await prisma.$disconnect()
	})
