// ─── News fetching & parsing (RSS 2.0 + content:encoded) ─────────────────────
import axios from 'axios'
import * as cheerio from 'cheerio'

// Default Liverpool FC news sources (RSS 2.0 — compatible with parseRSS below).
// All verified: Liverpool-specific + provide a description/content body.
export const DEFAULT_FEEDS = [
	{ name: 'BBC Sport — Liverpool', url: 'https://www.bbc.co.uk/sport/football/teams/liverpool/rss.xml' },
	{ name: 'This Is Anfield', url: 'https://www.thisisanfield.com/feed/' },
	{ name: 'Liverpool Echo', url: 'https://www.liverpoolecho.co.uk/all-about/liverpool-fc?service=rss' },
	{ name: 'Anfield Watch', url: 'https://anfieldwatch.co.uk/feed/' },
	{ name: 'Empire of the Kop', url: 'https://www.empireofthekop.com/feed/' },
	{ name: 'The Kop Times', url: 'https://thekoptimes.com/feed/' },
	{ name: 'Anfield Index', url: 'https://anfieldindex.com/feed/' },
]

export const DEFAULT_RSS_FEEDS = DEFAULT_FEEDS.map(f => f.url)

// Keywords used to keep only Liverpool-related content. All feeds above are
// already Liverpool-specific, so this acts as a safety net to drop any stray
// off-topic / other-club items that occasionally appear in a feed.
export const LIVERPOOL_KEYWORDS = [
	'liverpool', 'lfc', 'anfield', 'the kop', 'reds',
	'salah', 'van dijk', 'alisson', 'trent', 'alexander-arnold', 'robertson',
	'jota', 'gakpo', 'szoboszlai', 'mac allister', 'curtis jones', 'elliott',
	'gomez', 'konate', 'tsimikas', 'chiesa', 'bradley', 'endo', 'gravenberch',
	'nunez', 'diaz', 'quansah', 'kelleher', 'arne slot', 'slot', 'klopp',
]

// Convert an HTML fragment (e.g. a <content:encoded> body) to clean plain text.
export function htmlToText(html) {
	if (!html) return ''
	try {
		const $ = cheerio.load(html)
		$('script, style, noscript, iframe, video, audio, svg, figure, form, button, img, figcaption, .ad, .advert, .adsbygoogle, .social, .related, .newsletter').remove()
		$('p, br, div, li, h1, h2, h3, h4, h5, h6, blockquote, tr').after('\n')
		let text = $.text()
		text = text.replace(/\r/g, '')
		text = text.replace(/[ \t]+/g, ' ')
		text = text.replace(/\n[ \t]+/g, '\n')
		text = text.replace(/\n{3,}/g, '\n\n')
		return text.trim()
	} catch {
		return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
	}
}

// Extract the best image URL from an RSS <item>: media:content → media:thumbnail
// → enclosure → <img src> inside the HTML body. Uses [^>]* (not .*) so the match
// never leaks across tags or newlines.
export function extractImageUrl(itemXml, rawBody = '') {
	const sources = [
		itemXml.match(/<media:content[^>]*?url\s*=\s*["']([^"']+)["']/i),
		itemXml.match(/<media:thumbnail[^>]*?url\s*=\s*["']([^"']+)["']/i),
		itemXml.match(/<enclosure[^>]*?url\s*=\s*["']([^"']+)["']/i),
	]
	for (const m of sources) {
		if (m && m[1]) return m[1]
	}
	const img = (rawBody || '').match(/<img[^>]*?src\s*=\s*["']([^"']+)["']/i)
	return (img && img[1]) || null
}

// Parse RSS 2.0 XML into an array of items.
// Prefers <content:encoded> (full article) over <description> (excerpt).
export function parseRSS(xmlText) {
	const items = []
	const itemRegex = /<item>([\s\S]*?)<\/item>/g
	let match

	while ((match = itemRegex.exec(xmlText)) !== null) {
		const itemXml = match[1]
		const title = (itemXml.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || itemXml.match(/<title>(.*?)<\/title>/) || [])[1] || ''
		const link = (itemXml.match(/<link>(.*?)<\/link>/) || [])[1] || ''
		const description = (itemXml.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/) || itemXml.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || ''
		const contentEncoded = (itemXml.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/) || itemXml.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/) || [])[1] || ''
		const pubDate = (itemXml.match(/<pubDate><!\[CDATA\[(.*?)\]\]><\/pubDate>/) || itemXml.match(/<pubDate>(.*?)<\/pubDate>/) || [])[1] || ''

		if (title) {
			let pubDateMs = 0
			if (pubDate) {
				try { pubDateMs = Date.parse(pubDate.trim()) } catch { /* Ignore */ }
			}

			const decodedTitle = cheerio.load(title.trim()).text()
			// Full article text from <content:encoded>, falling back to <description>
			const rawBody = contentEncoded && contentEncoded.trim().length > 0 ? contentEncoded : description
			const decodedDescription = htmlToText(rawBody).slice(0, 4000)

			const imageUrl = extractImageUrl(itemXml, rawBody)

			items.push({
				title: decodedTitle,
				link: link.trim(),
				description: decodedDescription,
				pubDate: pubDate.trim(),
				pubDateMs: isNaN(pubDateMs) ? 0 : pubDateMs,
				image: imageUrl
			})
		}
	}
	return items
}

// Fetch and filter Liverpool news across the given feeds.
export async function fetchNews(activeFeeds) {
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

	// Exclude youth / women / academy content
	const firstTeamNews = allItems.filter(item => {
		const text = (item.title + ' ' + item.description).toLowerCase()
		return !text.includes('u21') && !text.includes('u18') && !text.includes('women') && !text.includes('academy')
	})

	// Keep only Liverpool-related content (safety net)
	const liverpoolNews = firstTeamNews.filter(item => {
		const text = (item.title + ' ' + item.description).toLowerCase()
		return LIVERPOOL_KEYWORDS.some(kw => text.includes(kw))
	})

	const now = Date.now()
	const twentyFourHours = 24 * 60 * 60 * 1000
	const filteredNews = liverpoolNews.filter(item => {
		if (item.pubDateMs) {
			return (now - item.pubDateMs) <= twentyFourHours
		}
		return true
	})

	// Sort by newest first (highest timestamp to lowest)
	return filteredNews.sort((a, b) => b.pubDateMs - a.pubDateMs)
}

// Trim a long translated body into a readable summary (cut at sentence boundary).
export function summarizeText(text, maxLen = 600) {
	if (!text) return ''
	const t = String(text).trim()
	if (t.length <= maxLen) return t
	let cut = t.slice(0, maxLen)
	const lastPunct = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('。'), cut.lastIndexOf('!'), cut.lastIndexOf('?'), cut.lastIndexOf('\n'))
	if (lastPunct > maxLen * 0.5) cut = cut.slice(0, lastPunct + 1)
	return cut.trim() + '…'
}

// Build a focused, non-duplicative extractive summary from article body text:
// drops junk sentences (source attribution / promo / credits), very short
// fragments, and sentences that substantially repeat the headline. Runs on the
// English text BEFORE translation so the caption is clean and not repetitive.
export function extractSummary(bodyText, title, maxChars = 1400) {
	if (!bodyText) return ''
	const text = String(bodyText).replace(/\s+/g, ' ').trim()
	if (!text) return ''

	const titleWords = new Set(
		String(title || '').toLowerCase().split(/[\W_]+/).filter(w => w.length > 3)
	)

	const JUNK = /appeared first on|want more .*? coverage|read more|continue reading|photo by|image via|subscribe|follow us on|click here|via getty|all rights reserved/i

	const sentences = text
		.split(/(?<=[.!?])\s+|\n+/)
		.map(s => s.trim())
		.filter(s => s.length > 0)

	const out = []
	let len = 0
	for (const s of sentences) {
		if (JUNK.test(s)) continue
		if (s.length < 25) continue
		const words = s.toLowerCase().split(/[\W_]+/).filter(w => w.length > 3)
		const overlap = words.filter(w => titleWords.has(w)).length
		if (words.length > 0 && overlap / words.length >= 0.6) continue
		if (len + s.length > maxChars) break
		out.push(s)
		len += s.length
	}
	return out.join(' ').trim()
}
