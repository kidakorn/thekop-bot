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

// Require a direct club reference, not a surname or "Reds" alone.
export function isLiverpoolNews({ title, description = '' }) {
	const lead = description.split(/(?<=[.!?])\s/)[0].slice(0, 240)
	const text = title + ' ' + lead
	if (/\b(?:u-?1[89]|u-?2[013]|women(?:'s)?|ladies|academy|under[- ](?:18|21)|liverpool (?:city council|airport|university|street))\b/i.test(text)) return false
	const club = /\b(?:liverpool|lfc|the kop)\b|ลิเวอร์พูล/i
	const incidental = /\b(?:ex[- ]|former |previously at )Liverpool\b/i
	if (incidental.test(text) && !club.test(text.replace(/\b(?:ex[- ]|former |previously at )Liverpool\b/gi, ''))) return false
	return club.test(title) || (club.test(lead) && /\b(?:reds|anfield|kop|squad|transfer|injury|signing|contract|match|team news)\b/i.test(title))
}

export function sameStory(a, b) {
	const tokens = t => new Set(t.toLowerCase().match(/[a-z0-9]+/g)?.filter(w => !/^(the|a|an|and|of|in|on|to|for|at|is|as|with|from|liverpool|lfc|reds)$/.test(w)))
	const x = tokens(a), y = tokens(b)
	const common = [...x].filter(w => y.has(w)).length
	return a.toLowerCase() === b.toLowerCase() || (common >= 3 && common / (x.size + y.size - common) >= 0.65)
}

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

// Keep descriptions attached to their own URLs, including responsive variants.
export function imageCandidates(candidates, base) {
	const images = new Map()
	for (const { url: value, descriptions = [] } of candidates) {
		if (!value || typeof value !== 'string') continue
		try {
			const url = new URL(value.replaceAll('&amp;', '&'), base)
			url.hash = ''
			if (!/^https?:$/.test(url.protocol) || !isUsableImage(url.href)) continue
			const previous = images.get(url.href)?.descriptions || []
			images.set(url.href, {
				url: url.href,
				descriptions: [...new Set([...previous, ...descriptions.filter(d => typeof d === 'string' && d.trim())])]
			})
		} catch { /* invalid URL */ }
	}
	return [...images.values()]
}

export function pictureSources($, images) {
	return images.toArray().flatMap(el => {
		const a = el.attribs
		const figure = $(el).closest('figure')
		const alt = el.name === 'source' ? $(el).closest('picture').find('img').first().attr('alt') : a.alt
		const descriptions = [alt, figure.children('figcaption').text().trim()]
		const sizes = (a['data-srcset'] || a.srcset || '').split(',').reverse()
			.map(entry => entry.trim().split(/\s+/)[0])
		return [...sizes, a['data-src'], a['data-lazy-src'], a.src].map(url => ({url, descriptions}))
	})
}

export const NON_ARTICLE_IMAGES = 'aside, nav, footer, .related, .recommended, .advertisement, .ad, .ads, .advert, .newsletter, .social'

function rssImages(xml, body, base) {
	const rss = cheerio.load(xml, {xml:true}, false)
	const media = rss('media\\:content, enclosure, media\\:thumbnail').toArray()
		.filter(({ attribs }) => !/^(audio|video)(\/|$)/i.test(attribs.type || attribs.medium || ''))
		.sort((a,b) => Number(a.name === 'media:thumbnail') - Number(b.name === 'media:thumbnail'))
		.map(el => ({
			url: el.attribs.url,
			descriptions: [el.attribs.alt, el.attribs.title, rss(el).children('media\\:title, media\\:description').text()]
		}))
	const $ = cheerio.load(body)
	$(NON_ARTICLE_IMAGES).remove()
	return imageCandidates([...media, ...pictureSources($, $('img, picture source'))], base)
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

			const articleLink = link.trim().replace(/^<!\[CDATA\[|\]\]>$/g, '').replaceAll('&amp;', '&')
			const imageCandidates = rssImages(itemXml, rawBody, articleLink)

			items.push({
				title: decodedTitle,
				link: articleLink,
				description: decodedDescription,
				pubDate: pubDate.trim(),
				pubDateMs: isNaN(pubDateMs) ? 0 : pubDateMs,
				imageCandidates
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

	const liverpoolNews = allItems.filter(isLiverpoolNews)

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
export function extractSummary(bodyText, title, maxChars = 600) {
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

	// Keep the lead, then prefer concrete details and what happens next.
	const facts = []
	for (const line of sentences) {
		if (JUNK.test(line) || line.length < 18 || line.length > Math.min(280,maxChars) || /(?:\.\.\.|…)$/.test(line)) continue
		const words = line.toLowerCase().match(/[a-z]{4,}/g) || []
		if (!words.length) continue
		const numbers = line.match(/\d+(?:[.,]\d+)*/g) || []
		const caveat = /\b(?:no|not|never|yet|unlikely|denied|without|haven't|hasn't|won't)\b/i.test(line)
		const overlaps = (other, tokens) => {
			if (numbers.some(n=>!(other.match(/\d+(?:[.,]\d+)*/g)||[]).includes(n))) return false
			if (caveat && !/\b(no|not|never|yet|unlikely|denied|without)\b/i.test(other)) return false
			return words.filter(w=>tokens.has(w)).length / words.length >= 0.7
		}
		if (overlaps(title,titleWords) || facts.some(f=>overlaps(f.line,f.tokens))) continue
		let score = numbers.length ? 2 : 0
		if (/\b(?:because|after|due to|following|since|injury|contract|bid|fee|scored|assist|training)\b/i.test(line)) score += 2
		if (/\b(?:next|before|until|expected|return|miss|assess|tomorrow|will|deadline|talks)\b/i.test(line)) score += 3
		if (caveat) score += 6
		facts.push({line,tokens:new Set(words),score,index:facts.length})
	}
	if (!facts.length) return ''
	const selected = [facts[0]]
	let length = facts[0].line.length
	for (const f of facts.slice(1).sort((a,b)=>b.score-a.score)) {
		if (length + 1 + f.line.length > maxChars) continue
		selected.push(f)
		length += 1 + f.line.length
		if (selected.length === 3) break
	}
	return selected.sort((a,b)=>a.index-b.index).map(f=>f.line).join('\n')
}

// ─── News classification & match-result freshness ─────────────────────────────

// Match results are only allowed shortly after the final whistle; older ones
// are skipped so the page doesn't fill up with stale score recaps.
export const MATCH_RESULT_MAX_AGE_HOURS = 4

const MATCH_REPORT_RE = /match report|player ratings|\bratings\b|highlights|as it happened|full[ -]?time|final score|verdict|5 things|three things|reaction|watch:/
const RESULT_RE = /\b(beat|beaten|defeat|defeated|lost|won|win|draw|drew|score|result|goals?)\b/
const UPDATE_RE = /transfer|injury|deal|sign(ed|ing)?|agree(d)?|confirm(ed)?|contract|press conference|team news|medical|scan|rumou?r|exclusive|talks|bid|loan|squad|lineup|available|return|training|fitness/

export function classifyNews(item) {
	const text = `${item.title || ''} ${item.description || ''}`.toLowerCase()
	const isMatch = MATCH_REPORT_RE.test(text) || RESULT_RE.test(text)
	const isUpdate = UPDATE_RE.test(text)
	return { isMatch, isUpdate }
}

export function isStaleMatchResult(item, maxAgeHours = MATCH_RESULT_MAX_AGE_HOURS) {
	const { isMatch } = classifyNews(item)
	if (!isMatch) return false
	if (!item.pubDateMs) return false
	return (Date.now() - item.pubDateMs) > maxAgeHours * 60 * 60 * 1000
}

// True if an image URL is worth using (skips data URIs, GIFs, and obvious
// placeholder / tracking / logo images).
export function isUsableImage(url) {
	if (!url) return false
	const u = String(url).toLowerCase()
	if (u.startsWith('data:')) return false
	if (/\.gif(\?|$)/.test(u)) return false
	if (/(logo|placeholder|advert|banner|sponsor|avatar|icon|pixel|spacer|1x1|blank|sprite|transparent)/.test(u)) return false
	return true
}
