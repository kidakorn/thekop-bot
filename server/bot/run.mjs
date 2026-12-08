import 'dotenv/config'
import axios from 'axios'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import FormData from 'form-data'
import * as cheerio from 'cheerio'
import { translate } from 'google-translate-api-x'
import crypto from 'crypto'
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import path from 'path'
import { readFile } from 'fs/promises'
import { GLOSSARY } from './glossary.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LOGO_PATH = path.join(__dirname, 'assets', 'LOGO.png')
const FONT_PATH = path.join(__dirname, 'assets', 'Prompt-Bold.ttf')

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

const DEFAULT_RSS_FEEDS = [
	'https://www.bbc.co.uk/sport/football/teams/liverpool/rss.xml',
	'https://www.liverpoolecho.co.uk/all-about/liverpool-fc?service=rss',
	'https://www.thisisanfield.com/feed/',
]

// Parse RSS XML to array
function parseRSS(xmlText) {
	const items = []
	const itemRegex = /<item>([\s\S]*?)<\/item>/g
	let match

	while ((match = itemRegex.exec(xmlText)) !== null) {
		const itemXml = match[1]
		const title = (itemXml.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || itemXml.match(/<title>(.*?)<\/title>/) || [])[1] || ''
		const link = (itemXml.match(/<link>(.*?)<\/link>/) || [])[1] || ''
		const description = (itemXml.match(/<description><!\[CDATA\[(.*?)\]\]><\/description>/) || itemXml.match(/<description>(.*?)<\/description>/) || [])[1] || ''
		const pubDate = (itemXml.match(/<pubDate><!\[CDATA\[(.*?)\]\]><\/pubDate>/) || itemXml.match(/<pubDate>(.*?)<\/pubDate>/) || [])[1] || ''

		if (title) {
			let pubDateMs = 0
			if (pubDate) {
				try { pubDateMs = Date.parse(pubDate.trim()) } catch (e) { /* Ignore */ }
			}

			const decodedTitle = cheerio.load(title.trim()).text()
			const cleanDescription = description.replace(/<[^>]+>/g, '').trim()
			const decodedDescription = cheerio.load(cleanDescription).text()

			const imageUrlMatch = itemXml.match(/<media:content.*?url=["'](.*?)["']/) || itemXml.match(/<enclosure.*?url=["'](.*?)["']/) || []
			const imageUrl = imageUrlMatch[1] || null

			items.push({
				title: decodedTitle,
				link: link.trim(),
				description: decodedDescription.slice(0, 1500),
				pubDate: pubDate.trim(),
				pubDateMs: isNaN(pubDateMs) ? 0 : pubDateMs,
				image: imageUrl
			})
		}
	}
	return items
}

async function fetchNews(activeFeeds) {
	const allItems = []

	for (const url of activeFeeds) {
		try {
			const res = await axios.get(url, { timeout: 10000 })
			const parsed = parseRSS(res.data)
			allItems.push(...parsed)
			console.log(`✅ Fetched ${parsed.length} items from ${url}`)
		} catch (err) {
			console.warn(`⚠️ Failed to fetch RSS from ${url}: ${err.message}`)
		}
	}

	const firstTeamNews = allItems.filter(item => {
		const text = (item.title + ' ' + item.description).toLowerCase()
		return !text.includes('u21') && !text.includes('u18') && !text.includes('women') && !text.includes('academy')
	})

	const now = Date.now()
	const twentyFourHours = 24 * 60 * 60 * 1000
	const filteredNews = firstTeamNews.filter(item => {
		if (item.pubDateMs) {
			return (now - item.pubDateMs) <= twentyFourHours
		}
		return true
	})

	// Sort by newest first (highest timestamp to lowest)
	return filteredNews.sort((a, b) => b.pubDateMs - a.pubDateMs)
}

// Extract main image from article HTML
async function getArticleImage(url) {
	try {
		const res = await axios.get(url, {
			timeout: 10000,
			headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
		})
		const $ = cheerio.load(res.data)
		let imgUrl = $('meta[property="og:image"]').attr('content')
		if (!imgUrl) imgUrl = $('meta[name="twitter:image"]').attr('content')
		return imgUrl
	} catch (err) {
		console.warn(`⚠️ Failed to scrape image from HTML for ${url}:`, err.message)
		return null
	}
}

// ─── Image Processing Pipeline ──────────────────────────────────────────────

function getNewsCategory(title) {
	const t = title.toLowerCase()
	if (t.includes('official') || t.includes('confirm') || t.includes('sign')) return 'OFFICIAL!'
	if (t.includes('here we go') || t.includes('agree')) return 'HERE WE GO!'
	if (t.includes('breaking')) return 'BREAKING NEWS'
	if (t.includes('injury') || t.includes('ruled out')) return 'INJURY UPDATE'
	return 'LATEST NEWS'
}

// ─── Category Headers (emoji + Thai) ─────────────────────────────────────────
const CATEGORY_HEADERS = {
	'OFFICIAL!': { emoji: '🔴', th: 'ยืนยันอย่างเป็นทางการ' },
	'HERE WE GO!': { emoji: '✅', th: 'ดีลใกล้ปิด' },
	'BREAKING NEWS': { emoji: '🚨', th: 'ข่าวด่วน' },
	'INJURY UPDATE': { emoji: '🏥', th: 'อัปเดตอาการบาดเจ็บ' },
	'LATEST NEWS': { emoji: '📰', th: 'ข่าวล่าสุด' },
}

// ─── Text cleanup + Thai glossary ────────────────────────────────────────────
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Generic cleanup: strip RSS junk (Read more, URLs) and normalize whitespace
function cleanupText(text) {
	if (!text) return ''
	let t = String(text)
	t = t.replace(/\b(Read more|Continue reading|อ่านเพิ่มเติม|อ่านต่อ|อ่านรายละเอียดเพิ่มเติม)\b.*$/gi, '')
	t = t.replace(/https?:\/\/\S+/g, '')
	t = t.replace(/[ \t]+/g, ' ')
	t = t.replace(/\s*\n\s*/g, '\n')
	t = t.trim()
	return t
}

// Fix Thai spelling of football terms / player names (applied after translation)
function applyGlossary(text) {
	if (!text) return text
	let result = String(text)
	const entries = Object.entries(GLOSSARY).sort((a, b) => b[0].length - a[0].length)
	for (const [en, th] of entries) {
		const hasSpace = /\s/.test(en)
		const pattern = hasSpace
			? new RegExp(escapeRegex(en), 'gi')
			: new RegExp(`\\b${escapeRegex(en)}\\b`, 'gi')
		result = result.replace(pattern, th)
	}
	return result
}

// Build the final Facebook caption: header + title + summary
function buildCaption(category, title, summary) {
	const header = CATEGORY_HEADERS[category] || CATEGORY_HEADERS['LATEST NEWS']
	return `${header.emoji} ${header.th} (${category})\n━━━━━━━━━━━━━━━━━━\n${title}\n\n${summary}`
}

function wrapText(text, maxChars = 32) {
	const words = text.split(' ')
	const lines = []
	let currentLine = ''

	for (const word of words) {
		if ((currentLine + word).length > maxChars) {
			if (currentLine) lines.push(currentLine.trim())
			currentLine = word + ' '
		} else {
			currentLine += word + ' '
		}
	}
	if (currentLine) lines.push(currentLine.trim())
	return lines
}

// สร้างรูป 1080×1080 จาก: รูปข่าว + gradient overlay + text + โลโก้
async function processImage(imageUrl, engTitle = '', thTitle = '', addTextOnImage = true) {
	const SIZE = 1080
	const BORDER = 12

	try {
		// 1. Download source image (with browser UA to avoid 403)
		const imgRes = await axios.get(imageUrl, {
			responseType: 'arraybuffer',
			timeout: 12000,
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
			}
		})
		const inputBuf = Buffer.from(imgRes.data)

		// 2. Resize to 1080×1080 (cover crop centre)
		const base = await sharp(inputBuf)
			.resize(SIZE, SIZE, { fit: 'cover', position: 'centre' })
			.toBuffer()

		// 3. Gradient overlay — เข้มขึ้นตั้งแต่ 40% ถึงล่างสุด
		const gradientSvg = `<svg width="${SIZE}" height="${SIZE}" xmlns="http://www.w3.org/2000/svg">
			<defs>
				<linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%"   stop-color="#000" stop-opacity="0.0"/>
					<stop offset="40%"  stop-color="#000" stop-opacity="0.20"/>
					<stop offset="75%"  stop-color="#000" stop-opacity="0.75"/>
					<stop offset="100%" stop-color="#000" stop-opacity="0.95"/>
				</linearGradient>
			</defs>
			<rect width="${SIZE}" height="${SIZE}" fill="url(#g)"/>
		</svg>`

		// 4. Text Overlay (Native Sharp text using Pango)
		const tag = getNewsCategory(engTitle)
		const wrappedLines = wrapText(thTitle, 40)

		// 5. Logo — resize ให้ไม่เกิน 180px และวาง bottom-right
		const logoBuf = await sharp(LOGO_PATH)
			.resize(180, 180, { fit: 'inside' })
			.toBuffer()
		const logoMeta = await sharp(logoBuf).metadata()
		const logoW = logoMeta.width ?? 180
		const logoH = logoMeta.height ?? 180

		// 6. Composite: gradient + text + logo
		const compositeLayers = [
			{ input: Buffer.from(gradientSvg), top: 0, left: 0 }
		]

		if (addTextOnImage) {
			// Add Category Tag
			const tagBuf = await sharp({
				text: {
					text: `<span foreground="white" font="Prompt Bold 46" letter_spacing="2000">${tag}</span>`,
					fontfile: FONT_PATH,
					rgba: true,
					dpi: 72
				}
			}).png().toBuffer();

			// Position the tag neatly at the bottom-left
			compositeLayers.push({ input: tagBuf, top: SIZE - 120, left: 60 })
		}

		compositeLayers.push({
			input: logoBuf,
			top: SIZE - logoH - 28,
			left: SIZE - logoW - 28,
		})

		const result = await sharp(base)
			.composite(compositeLayers)
			.jpeg({ quality: 90 })
			.toBuffer()

		console.log(`🖼️ processImage: success (${(result.length / 1024).toFixed(0)} KB)`)
		return result

	} catch (err) {
		console.warn(`⚠️ processImage failed: ${err.message}`)
		return null
	}
}

// Post to Facebook Page
async function postToFacebook(caption, thTitle, link, imageUrl, rawTitle, pageSetting, dbPostId) {
	const { pageId } = pageSetting
	const pageAccessToken = decryptToken(pageSetting.pageAccessToken)

	if (!pageAccessToken || !pageId) throw new Error('Missing Facebook Page ID or Access Token')

	const fullCaption = `${caption}\n\n#Liverpool #LFC #YNWA #คอบอลเดอะค็อป #ลิเวอร์พูล`
	const commentText = `อ่านรายละเอียดข่าวฉบับเต็มได้ที่นี่ 👇\n${link}`
	let fbPostId = null

	if (pageSetting.postAsPhoto && imageUrl) {
		// Process image: resize 1080×1080 + gradient + text + logo
		const processedBuf = await processImage(imageUrl, rawTitle, thTitle, pageSetting.addTextOnImage)

		if (processedBuf) {
			// Upload as multipart buffer (not URL)
			const photoForm = new FormData()
			photoForm.append('source', processedBuf, { filename: 'photo.jpg', contentType: 'image/jpeg' })
			photoForm.append('message', fullCaption)
			photoForm.append('access_token', pageAccessToken)

			const response = await axios.post(
				`https://graph.facebook.com/v20.0/${pageId}/photos`,
				photoForm,
				{ headers: photoForm.getHeaders() }
			)
			fbPostId = response.data.id
		} else {
			// Fallback to link post if image processing fails
			console.warn('⚠️ Image processing failed, falling back to link post')
			const response = await axios.post(
				`https://graph.facebook.com/v20.0/${pageId}/feed`,
				{ message: fullCaption, link, access_token: pageAccessToken }
			)
			fbPostId = response.data.id
		}
	} else {
		// 1. Post as Link Preview (100% Copyright Safe, Default)
		const response = await axios.post(
			`https://graph.facebook.com/v20.0/${pageId}/feed`,
			{ message: fullCaption, link, access_token: pageAccessToken }
		)
		fbPostId = response.data.id
	}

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

					// Use raw Shopee link so Facebook shows Shopee preview
					const affiliateComment = `${ctaText}\n${selectedLink.url}`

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

		const isDuplicate = (newTitle) => {
			const newWords = newTitle.toLowerCase().split(/[\W_]+/).filter(w => w.length > 3)
			return recentPosts.some(p => {
				const oldWords = p.title.toLowerCase().split(/[\W_]+/).filter(w => w.length > 3)
				const matchCount = newWords.filter(w => oldWords.includes(w)).length
				return matchCount >= 4
			})
		}

		let latest = null
		for (const item of news) {
			const existing = await prisma.post.findFirst({
				where: { userId: pageSetting.userId, link: item.link }
			})
			if (!existing && !isDuplicate(item.title)) {
				latest = item
				break
			}
		}

		if (!latest) {
			console.warn(`⚠️ No unposted new articles found for User [${pageSetting.userId}]`)
			return
		}

		const category = getNewsCategory(latest.title)

		let title = cleanupText(latest.title)
		let summary = cleanupText(latest.description)

		if (pageSetting.disableAi) {
			console.log(`🤖 AI is disabled for User [${pageSetting.userId}]. Using raw English.`)
		} else {
			console.log(`🤖 Translating using google-translate-api-x for User [${pageSetting.userId}]...`)
			try {
				const titleRes = await translate(latest.title, { to: 'th' })
				const descRes = await translate(latest.description, { to: 'th' })

				title = applyGlossary(cleanupText(titleRes.text))
				summary = applyGlossary(cleanupText(descRes.text))
			} catch (err) {
				console.warn(`⚠️ Free translation failed for User [${pageSetting.userId}], falling back to raw English:`, err.message)
			}
		}

		const caption = buildCaption(category, title, summary)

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

		const articleImageUrl = latest.image || await getArticleImage(latest.link)

		console.log(`📢 Posting for User [${pageSetting.userId}]...`)
		const fbPostId = await postToFacebook(caption, title, latest.link, articleImageUrl, latest.title, pageSetting, post.id)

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
		try { newsTimes = JSON.parse(pageSetting.newsSchedule) } catch (e) { }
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
async function cleanupOldPosts() {
	try {
		const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
		const deleted = await prisma.post.deleteMany({
			where: { createdAt: { lt: oneDayAgo } }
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
		await cleanupOldPosts()

		const allSettings = await prisma.pageSetting.findMany()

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
		console.error('Fatal error:', err)
		await recordLastRun(false, err.message || 'Unknown error')
	} finally {
		await prisma.$disconnect()
		process.exit(0)
	}
}

main()