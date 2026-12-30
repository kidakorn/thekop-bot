import { fileURLToPath } from 'node:url'
import axios from 'axios'
import FormData from 'form-data'
import * as cheerio from 'cheerio'
import sharp from 'sharp'
import { translate } from 'google-translate-api-x'
import { GLOSSARY } from './glossary.mjs'
import { imageUrls, pictureSources, htmlToText, extractSummary, DEFAULT_FEEDS } from './news.mjs'
import { cleanupTitle, humanizeThai, narrateThai } from './thai-summary.mjs'

export function articleData(html, url) {
	const $ = cheerio.load(html)
	$('aside, nav, footer, .related, .advertisement, .ad, .recommended, figcaption').remove()
	const images = $('meta[property="og:image"], meta[property="og:image:url"], meta[name="twitter:image"], meta[property="twitter:image"]').map((_, el) => $(el).attr('content')).get()
	function collect(node) {
		if (Array.isArray(node)) return node.forEach(collect)
		if (!node || typeof node !== 'object') return
		if (node['@graph']) collect(node['@graph'])
		if (/Article|NewsPosting/i.test(node['@type'])) {
			for (const image of [node.image].flat()) images.push(image?.url || image?.contentUrl || image)
		}
	}
	$('script[type="application/ld+json"]').each((_, el) => {
		try { collect(JSON.parse($(el).html())) } catch { /* malformed metadata */ }
	})
	const root = $('article').first()
	images.push(...pictureSources(root.find('figure img, picture source, picture img, img').slice(0, 3)))
	const paragraphs = root.find('p').map((_, p) => htmlToText($(p).html())).get()
	return {
		images: imageUrls(images, url),
		text: (paragraphs.join(' ') || $('meta[property="og:description"],meta[name="description"]').first().attr('content') || '').slice(0,4000)
	}
}

async function download(url, signal, photo) {
	const res = await axios.get(url, {
		signal, timeout: 7000, maxContentLength: 10 * 1024 * 1024,
		responseType: photo ? 'arraybuffer' : 'text',
		headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TheKopBot/1.0)' }
	})
	if (photo && !/^image\//i.test(res.headers['content-type'])) throw new Error('Expected image')
	return res.data
}

async function render(data, label) {
	const img = sharp(data, { limitInputPixels: 40000000 })
	const { format, width, height } = await img.metadata()
	if (!['jpeg','webp','png','avif','heif'].includes(format) || width < 400 || height < 225 || width > 3 * height) return null
	const base = await img.rotate().resize(1920,1920,{ fit:'inside', withoutEnlargement:true }).jpeg({ quality:90 }).toBuffer()
	if (!label) return base
	try {
		const overlay = await sharp({ text: { text: '<span foreground="white">' + label.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;') + '</span>', font:'Prompt Bold 26', width:Math.min(width,height,900)-24, rgba:true, fontfile: fileURLToPath(new URL('./assets/Prompt-Bold.ttf', import.meta.url)) } })
		.flatten({ background:'#790018' }).png().toBuffer()
		return await sharp(base).composite([{input:overlay, gravity:'south'}]).jpeg().toBuffer()
	} catch {
		return base
	}
}

// ─── Text cleanup + Thai glossary ────────────────────────────────────────────
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Generic cleanup: strip RSS junk (Read more, URLs), source attribution, and
// normalize whitespace. Runs on English text BEFORE translation.
function cleanupText(text) {
	if (!text) return ''
	let t = String(text)
	// WordPress auto-injected source attribution ("The post … appeared first on …" + site name)
	t = t.replace(/\bThe post\b[\s\S]*?\bappeared first on\b[^\n.]*/gi, '')
	t = t.replace(/\bappeared first on\b[^\n.]*/gi, '')
	// Self-promo lines ("Want more … coverage? …")
	t = t.replace(/\bWant more\b[\s\S]*?\bcoverage\?[^\n]*/gi, '')
	// Image credits / bylines (in-article citations like "according to Sky Sports" are kept)
	t = t.replace(/\(Photo by[^)]*\)/gi, '')
	t = t.replace(/\bImage via\b[^\n.]*/gi, '')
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


function status(title, host) {
	if (/\b(rumou?rs?|could|might|linked|interest(?:ed)?|target|speculation|eyeing)\b/i.test(title)) return '🔴 ข่าวลือ'
	if (/(^|\.)liverpoolfc\.com$/.test(host) && /\b(confirm[s]?|announce[s]?|official|completes? signing)\b/i.test(title)) return '✅ สโมสรยืนยัน'
	return '📰 รายงานข่าว'
}

async function translateNews(title, summary, translator) {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			const lines = []
			for (const original of [title, summary].filter(Boolean)) {
				const { text } = await translator(original, { to:'th' })
				if (!/[ก-๙]/.test(text) || (original.match(/\d+/g) || []).some(n => !text.match(/\d+/g)?.includes(n))) throw new Error('Invalid translation')
				lines.push(applyGlossary(cleanupText(text)))
			}
			return [cleanupTitle(lines[0]), humanizeThai(lines[1] || '')]
		} catch (err) {
			if (attempt) console.warn('Skipping article after translation retry:', err.message)
		}
	}
	return null
}

export async function prepare(item, settings, { get = download, translator = translate } = {}) {
	if (!/^https?:\/\//i.test(item.link) || !URL.canParse(item.link)) return null
	const host = new URL(item.link).hostname.replace(/^www\./,'')
	const source = DEFAULT_FEEDS.find(feed => new URL(feed.url).hostname.replace(/^www\./,'') === host)?.name || host.split('.')[0]
	let signal = AbortSignal.timeout(30000)
	let article
	async function loadArticle() {
		if (!article) {
			try { article = articleData(await get(item.link, signal, false), item.link) }
			catch { article = { images:[], text:'' } }
		}
		return article
	}
	let body = cleanupText(item.description)
	if (body.length < 300 || !extractSummary(body, item.title)) {
		const full = cleanupText((await loadArticle()).text)
		if (full.length > body.length) body = full
	}
	let title = cleanupText(item.title)
	let summary = extractSummary(body, title)
	if (!title || !summary) return null
	if (!settings.disableAi) {
		const translated = await translateNews(title, summary, translator)
		if (!translated) return null
		;[title, summary] = translated
	}
	const normalize = t => t.replace(/[\s\p{P}]/gu,'')
	if (!title || !summary) return null
	const paragraphs = narrateThai(summary).split('\n\n').filter(p => normalize(p) !== normalize(title))
	if (!paragraphs.length) return null
	const caption = [status(item.title, host) + ' | ' + title, ...paragraphs.slice(0,2), 'ที่มา ' + source, '#Liverpool #LFC #ลิเวอร์พูล #คอบอลเดอะค็อป'].join('\n\n')
	let photo = null
	if (settings.postAsPhoto !== false) {
		signal = AbortSignal.timeout(30000)
		const seen = new Set()
		async function tryImages(urls, limit) {
			for (const url of urls) {
				if (signal.aborted || seen.size >= limit) break
				if (seen.has(url)) continue
				seen.add(url)
				try {
					const data = await get(url, signal, true)
					if (signal.aborted) break
					const result = await render(data, settings.addTextOnImage ? title : '')
					if (result && !signal.aborted) return result
				} catch { /* try the next image from the same story */ }
			}
			return null
		}
		const rss = item.imageCandidates || []
		photo = await tryImages(rss, 2)
		if (!photo && !signal.aborted) photo = await tryImages([...(await loadArticle()).images, ...rss], 5)
	}
	return { caption, photo }
}

export async function publish(pageId, token, message, photo, post = axios.post) {
	const base = 'https://graph.facebook.com/v20.0/' + pageId
	let data
	if (photo) {
		const form = new FormData()
		form.append('source', photo, { filename:'photo.jpg', contentType:'image/jpeg' })
		form.append('message', message)
		form.append('access_token', token)
		try {
			data = (await post(base + '/photos', form, { headers:form.getHeaders(), timeout:30000 })).data
			if (!data?.id && !data?.post_id) throw new Error('Unknown photo publish result')
		} catch (err) {
			const error = err.response?.data?.error
			if (err.response?.status !== 400 || error?.is_transient || error?.code !== 324) throw err
		}
	}
	if (!data) data = (await post(base + '/feed', { message, access_token:token }, {timeout:30000})).data
	if (!data?.post_id && !data?.id) throw new Error('Unknown publish result')
	return data.post_id || data.id
}
