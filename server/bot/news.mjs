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

			const imageUrlMatch = itemXml.match(/<media:content.*?url=["'](.*?)["']/) || itemXml.match(/<enclosure.*?url=["'](.*?)["']/) || []
			const imageUrl = imageUrlMatch[1] || null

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
