import 'dotenv/config'
import { ownerId } from '../../lib/owner.mjs'
import axios from 'axios'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import crypto from 'crypto'
import { DEFAULT_RSS_FEEDS, fetchNews, classifyNews, isStaleMatchResult, sameStory } from './news.mjs'
import { prepare, publish } from './story.mjs'

const ALGORITHM = 'aes-256-gcm'

function getKey() {
	const secret = process.env.NEXTAUTH_SECRET
	if (!secret) throw new Error('NEXTAUTH_SECRET is not set in environment variables')
	return crypto.scryptSync(secret, 'salt', 32)
}

function decryptToken(encryptedText) {
	if (!encryptedText) return encryptedText

	try {
		const parts = encryptedText.split(':')
		if (parts.length !== 3) {
			return encryptedText
		}

		const [ivHex, authTagHex, encryptedDataHex] = parts
		const iv = Buffer.from(ivHex, 'hex')
		const authTag = Buffer.from(authTagHex, 'hex')

		const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv)
		decipher.setAuthTag(authTag)

		let decrypted = decipher.update(encryptedDataHex, 'hex', 'utf8')
		decrypted += decipher.final('utf8')

		return decrypted
	} catch (err) {
		console.error('Decryption error (might be plain-text token):', err.message)
		return encryptedText
	}
}

// Initialize Prisma
const { Pool } = pg
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

// (RSS parsing + fetching moved to news.mjs)

async function postToFacebook(caption, photo, link, pageSetting) {
	const { pageId } = pageSetting
	const pageAccessToken = decryptToken(pageSetting.pageAccessToken)
	if (!pageAccessToken || !pageId) throw new Error('Missing Facebook Page ID or Access Token')
	const commentText = `อ่านรายละเอียดข่าวฉบับเต็มได้ที่นี่ 👇\n${link}`
	const fbPostId = await publish(pageId, pageAccessToken, caption, photo)

	// 2. Post Comment with Link
	try {
		await axios.post(
			`https://graph.facebook.com/v20.0/${fbPostId}/comments`,
			{ message: commentText, access_token: pageAccessToken }
		)
		console.log(`💬 Added link to the first comment of post ${fbPostId}`)
	} catch (commentErr) {
		console.error(`⚠️ Failed to add comment to post ${fbPostId}:`, commentErr.response?.data || commentErr.message)
	}

	// 3. Post Affiliate Comment
	if (pageSetting.affiliateEnabled && pageSetting.affiliateLinks) {
		try {
			const links = JSON.parse(pageSetting.affiliateLinks)
			if (links.length > 0) {
				let selectedLink = null
				let newIndex = pageSetting.lastAffiliateIndex || 0

				if (pageSetting.affiliateMode === 'fixed') {
					selectedLink = links[0]
				} else if (pageSetting.affiliateMode === 'random') {
					selectedLink = links[Math.floor(Math.random() * links.length)]
				} else { // rotate
					if (newIndex >= links.length) newIndex = 0
					selectedLink = links[newIndex]
					newIndex++

					// Update db for next rotation
					await prisma.pageSetting.update({
						where: { userId: pageSetting.userId },
						data: { lastAffiliateIndex: newIndex }
					})
				}

				if (selectedLink) {
					const ctaText = pageSetting.affiliateTag || 'ช้อปสินค้า Liverpool แท้'

					// Use raw Shopee link so Facebook shows Shopee preview.
					// Include the product name (label) as an attention-grabbing first line.
					const affiliateComment = selectedLink.label
						? `${selectedLink.label}\n${ctaText}\n${selectedLink.url}`
						: `${ctaText}\n${selectedLink.url}`

					await axios.post(
						`https://graph.facebook.com/v20.0/${fbPostId}/comments`,
						{ message: affiliateComment, access_token: pageAccessToken }
					)
					console.log(`🛍️ Added Affiliate comment to post ${fbPostId}`)
				}
			}
		} catch (affiliateErr) {
			console.error(`⚠️ Failed to add affiliate comment:`, affiliateErr.response?.data || affiliateErr.message)
		}
	}

	return fbPostId
}

// Core bot function for a specific user
async function runBotForUser(pageSetting, activeFeeds) {
	let post = null
	try {
		console.log(`\n📰 Fetching Liverpool news for User [${pageSetting.userId}]...`)
		const news = await fetchNews(activeFeeds)

		if (!news.length) {
			console.warn(`⚠️ No new articles found for User [${pageSetting.userId}]`)
			return
		}

		// Anti-duplicate logic for this user
		const recentPosts = await prisma.post.findMany({
			where: {
				userId: pageSetting.userId,
				createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
			},
			select: { title: true }
		})

		const isDuplicate = title => recentPosts.some(p => sameStory(title, p.title))

		// Drop stale match reports (only fresh post-match results are allowed).
		const candidates = news.filter(item => !isStaleMatchResult(item))

		// Prefer news updates (transfer/injury/team news) over general news, and
		// keep fresh match results at the bottom.
		const rank = (item) => {
			const { isMatch, isUpdate } = classifyNews(item)
			if (isUpdate) return 0
			if (isMatch) return 2
			return 1
		}
		const sorted = [...candidates].sort((a, b) => rank(a) - rank(b) || (b.pubDateMs - a.pubDateMs))

		let latest = null, story
		for (const item of sorted) {
			const existing = await prisma.post.findFirst({
				where: { userId: pageSetting.userId, link: item.link }
			})
			if (!existing && !isDuplicate(item.title)) {
				story = await prepare(item, pageSetting)
				if (!story) continue
				latest = item
				break
			}
		}

		if (!latest) {
			console.warn(`⚠️ No unposted new articles found for User [${pageSetting.userId}]`)
			return
		}

		const { caption, photo } = story

		// Save to DB with PENDING status
		post = await prisma.post.create({
			data: {
				userId: pageSetting.userId,
				title: latest.title,
				content: caption,
				link: latest.link,
				status: 'PENDING',
			},
		})

		console.log(`📢 Posting for User [${pageSetting.userId}]...`)
		const fbPostId = await postToFacebook(caption, photo, latest.link, pageSetting)

		// Update status to POSTED
		await prisma.post.update({
			where: { id: post.id },
			data: { status: 'POSTED', fbPostId, postedAt: new Date() },
		})

		console.log(`✅ Posted! FB Post ID: ${fbPostId} for User [${pageSetting.userId}]`)
	} catch (err) {
		console.error(`❌ Bot error for User [${pageSetting.userId}]:`, err.message)
		if (err.response && err.response.data) {
			console.error('❌ Response data:', JSON.stringify(err.response.data, null, 2))
		}

		// Update status to FAILED if post was created
		if (post?.id) {
			await prisma.post.update({
				where: { id: post.id },
				data: { status: 'FAILED' },
			})
		}
	}
}

// Check if we are currently inside a scheduled slot (Bangkok time) and haven't posted for it yet
async function isScheduledTime(pageSetting) {
	let newsTimes = ['08:00', '12:00', '16:00', '20:00']
	if (pageSetting.newsSchedule) {
		try { newsTimes = JSON.parse(pageSetting.newsSchedule) } catch { }
	}

	const now = new Date()
	// Bangkok is UTC+7 and has no daylight saving time
	const bkkNow = new Date(now.getTime() + 7 * 60 * 60 * 1000)
	const bkkHour = String(bkkNow.getUTCHours()).padStart(2, '0')
	const bkkMinute = String(bkkNow.getUTCMinutes()).padStart(2, '0')
	const currentMinutes = bkkNow.getUTCHours() * 60 + bkkNow.getUTCMinutes()

	console.log(`🕐 Current Bangkok time: ${bkkHour}:${bkkMinute}, Schedules: ${newsTimes.join(', ')}`)

	// Find the most recent scheduled slot that started within the last 60 minutes
	let latestSlot = null
	for (const t of newsTimes) {
		const [h, m] = t.split(':').map(Number)
		if (Number.isNaN(h) || Number.isNaN(m)) continue
		const slotMinutes = h * 60 + m
		const diff = currentMinutes - slotMinutes
		if (diff >= 0 && diff < 60) {
			if (!latestSlot || slotMinutes > latestSlot.minutes) {
				latestSlot = { time: t, minutes: slotMinutes, diff }
			}
		}
	}

	if (!latestSlot) return false

	// Slot start time in UTC (Bangkok - 7h)
	const slotStartUtc = new Date(now.getTime() - latestSlot.diff * 60 * 1000)

	// Dedup: skip if we already created a post for this slot
	const recentPost = await prisma.post.findFirst({
		where: {
			userId: pageSetting.userId,
			createdAt: { gte: slotStartUtc }
		},
		orderBy: { createdAt: 'desc' }
	})

	if (recentPost) {
		console.log(`⏰ Schedule ${latestSlot.time} already fulfilled for User [${pageSetting.userId}] (post at ${recentPost.createdAt.toISOString()}). Skipping.`)
		return false
	}

	return true
}

// Auto-delete posts older than 24 hours to save Database space
async function cleanupOldPosts(userId) {
	try {
		const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
		const deleted = await prisma.post.deleteMany({
			where: { userId, createdAt: { lt: oneDayAgo } }
		})
		if (deleted.count > 0) {
			console.log(`🧹 Cleaned up ${deleted.count} old posts (>24hrs).`)
		}
	} catch (err) {
		console.error('❌ Failed to clean up old posts:', err.message)
	}
}

// Entry point based on CLI arguments
const args = process.argv.slice(2)

// Record a lightweight "last run" marker so the dashboard can show bot health
async function recordLastRun(ok, message) {
	try {
		const value = JSON.stringify({ at: new Date().toISOString(), ok, message })
		await prisma.setting.upsert({
			where: { key: 'last_bot_run' },
			update: { value },
			create: { key: 'last_bot_run', value },
		})
	} catch (err) {
		console.warn('⚠️ Failed to record last_bot_run:', err.message)
	}
}

async function main() {
	const runMessage = args.join(' ') || 'no-args'
	try {
		const userId = await ownerId(prisma)
		if (!userId) throw new Error('Cannot identify a single owner. Check ADMIN_USER_ID.')
		await cleanupOldPosts(userId)

		const allSettings = await prisma.pageSetting.findMany({ where: { userId } })

		if (allSettings.length === 0) {
			console.log('⚠️ No PageSettings found in database. Exiting.')
			await recordLastRun(true, 'No PageSettings found')
			return
		}

		for (const pageSetting of allSettings) {
			if (!pageSetting.pageId || !pageSetting.pageAccessToken) {
				console.log(`⚠️ User [${pageSetting.userId}] has incomplete Facebook setup. Skipping.`)
				continue
			}

			const rssSources = await prisma.rssSource.findMany({
				where: { userId: pageSetting.userId, isActive: true }
			})

			const activeFeeds = rssSources.length > 0
				? rssSources.map(r => r.url)
				: DEFAULT_RSS_FEEDS

			if (args.includes('--news')) {
				await runBotForUser(pageSetting, activeFeeds)
			} else if (args.includes('--scheduled-news')) {
				if (await isScheduledTime(pageSetting)) {
					await runBotForUser(pageSetting, activeFeeds)
				} else {
					console.log(`⏰ Not a scheduled time for User [${pageSetting.userId}]. Skipping.`)
				}
			} else if (args.includes('--refresh-token')) {
				console.log('🔑 Token refresh triggered — no action needed in current architecture')
			} else {
				console.log('⚠️ Please provide an argument: --news, --scheduled-news, or --refresh-token')
				break
			}
		}

		await recordLastRun(true, runMessage)
	} catch (err) {
		process.exitCode = 1
		console.error('Fatal error:', err)
		await recordLastRun(false, err.message || 'Unknown error')
	} finally {
		await prisma.$disconnect()
	}
}

main()