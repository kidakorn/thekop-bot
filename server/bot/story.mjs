import { fileURLToPath } from 'node:url'
import axios from 'axios'
import FormData from 'form-data'
import * as cheerio from 'cheerio'
import sharp from 'sharp'
import { translate } from 'google-translate-api-x'
import { GLOSSARY } from './glossary.mjs'
import { imageCandidates, pictureSources, NON_ARTICLE_IMAGES, htmlToText, extractSummary, DEFAULT_FEEDS } from './news.mjs'
import { cleanupTitle, humanizeThai, narrateThai } from './thai-summary.mjs'

export function articleData(html, url) {
	const $ = cheerio.load(html)
	$(NON_ARTICLE_IMAGES).remove()
	const descriptionsByFamily = new Map()
	const images = $('meta[property], meta[name]').toArray().flatMap(({attribs}) => {
		const key = attribs.property || attribs.name
		if (!/^(og|twitter):image(?::(?:url|secure_url|alt))?$/.test(key)) return []
		const family = key.split(':')[0]
		if (key.endsWith(':alt')) {
			const image = descriptionsByFamily.get(family)
			if (image) image.descriptions.push(attribs.content)
			return []
		}
		const previous = descriptionsByFamily.get(family)
		if (previous && (key.includes(':url') || key.endsWith(':secure_url'))) {
			return [{url:attribs.content, descriptions:previous?.descriptions || []}]
		}
		const image = {url:attribs.content, descriptions:[]}
		descriptionsByFamily.set(family, image)
		return [image]
	})
	function collect(node) {
		if (Array.isArray(node)) return node.forEach(collect)
		if (!node || typeof node !== 'object') return
		if (node['@graph']) collect(node['@graph'])
		if (/Article|NewsPosting/i.test(node['@type'])) {
			const articleUrl = node.url || node.mainEntityOfPage?.['@id']
			if (typeof articleUrl === 'string' && !sameArticle(articleUrl, url)) return
			for (const image of [node.image].flat()) {
				images.push({url:image?.url || image?.contentUrl || image, descriptions:[image?.caption,image?.description,image?.name]})
			}
		}
	}
	$('script[type="application/ld+json"]').each((_, el) => {
		try { collect(JSON.parse($(el).html())) } catch { /* malformed metadata */ }
	})
	const root = $('article').first()
	images.push(...pictureSources($, root.find('img, picture source')))
	root.find('figure, figcaption').remove()
	const paragraphs = root.find('p').map((_, p) => htmlToText($(p).html())).get()
	return {
		images: imageCandidates(images, url),
		text: (paragraphs.join(' ') || $('meta[property="og:description"],meta[name="description"]').first().attr('content') || '').slice(0,4000)
	}
}

function sameArticle(candidate, base) {
	try {
		const identity = url => url.hostname.replace(/^www\./,'') + url.pathname.replace(/\/$/, '')
		return identity(new URL(candidate, base)) === identity(new URL(base))
	} catch { return false }
}

const normalizeSubject = text => text.normalize('NFD').replace(/\p{M}/gu,'')
	.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const names = text => text.match(/(?<![\p{L}])\p{Lu}[\p{Ll}]+(?:[-’']\p{Lu}?[\p{Ll}]+)?(?:\s+(?:van|de|di|dos|del|da|der))*\s+\p{Lu}[\p{Ll}]+(?:[-’']\p{Lu}?[\p{Ll}]+)?/gu) || []
const genericWords = /\b(?:liverpool|anfield|reds|football|premier|league|transfer|news|united|city|against|photo|image|training|cup|watch|official|saturday|sunday|monday|tuesday|wednesday|thursday|friday)\b/
const namedSubjects = text => names(text).map(normalizeSubject).filter(name => !genericWords.test(name))
const includesSubject = (text, name) => (' ' + text + ' ').includes(' ' + name + ' ')
const liverpool = /\b(?:liverpool(?: fc)?|lfc)\b/
const anfield = /\banfield\b/
const teamScene = /\b(?:players|squad|team|training|celebrat\w*|line[ -]?up|stadium|pitch|supporters|fans|kick[ -]?off|match)\b/

function matchesNewsImage(image, headline, lead) {
	const story = normalizeSubject(headline)
	const context = normalizeSubject(lead)
	const headlineNames = namedSubjects(headline)
	const transfer = /\b(?:transfer|bid|sign\w*|linked|interest\w*|target|deal|move)\b/.test(story)
	const storyNames = headlineNames.length ? headlineNames : namedSubjects(lead)
	const subjects = transfer ? storyNames.slice(0, 1) : storyNames
	const matchup = /\b(?:vs|v|against|beat|defeat|draw with|face|host) ([a-z]+(?: (?:city|united|villa|town|forest))?)\b/g
	const opponents = [...(story + ' ' + context).matchAll(matchup)].map(match => match[1])
	return image.descriptions.some(description => {
		const visual = normalizeSubject(description)
		if (!visual || visual === story || /\b(?:placeholder|advertisement|stock photo|file photo|logo|illustration|graphic|collage)\b/.test(visual)) return false
		const photoNames = namedSubjects(description)
		if (subjects.some(name => includesSubject(visual,name) && !opponents.some(opponent => includesSubject(name,opponent)))) return true
		if (transfer || (headlineNames.length && !opponents.length)) return false
		if (anfield.test(story) && anfield.test(visual) && /\b(stadium|pitch|stand|kop|outside|inside|aerial)\b/.test(visual)) return true
		if (!liverpool.test(visual) || !teamScene.test(visual)) return false
		// Team photos need a shared match, opponent or team activity, not a club name alone.
		if (opponents.some(opponent => opponent.length > 3 && includesSubject(visual,opponent))) return true
		return !photoNames.length && /\btrain(?:ing|s|ed)?\b/.test(story) && /\btraining\b/.test(visual)
	})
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

function category(title, host) {
	if (status(title, host) === '✅ สโมสรยืนยัน') return 'OFFICIAL!'
	if (/\bhere we go\b/i.test(title)) return 'HERE WE GO!'
	if (/\bbreaking\b/i.test(title)) return 'BREAKING NEWS'
	if (/\b(injury|ruled out)\b/i.test(title)) return 'INJURY UPDATE'
	return 'LATEST NEWS'
}

async function render(data, tag) {
	const img = sharp(data, { limitInputPixels: 40000000 })
	const { format, width, height } = await img.metadata()
	if (!['jpeg','webp','png','avif','heif'].includes(format) || width < 400 || height < 225 || width > 3 * height) return null
	const SIZE = 1080
	const base = img.rotate().resize(SIZE, SIZE, { fit:'cover', position:'centre' })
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
	const logoBuf = await sharp(fileURLToPath(new URL('./assets/LOGO.png', import.meta.url)))
		.resize(180, 180, { fit: 'inside' })
		.toBuffer()
	const logoMeta = await sharp(logoBuf).metadata()
	const logoW = logoMeta.width ?? 180
	const logoH = logoMeta.height ?? 180
	const compositeLayers = [
		{ input: Buffer.from(gradientSvg), top: 0, left: 0 }
	]
	if (tag) {
		const tagBuf = await sharp({
			text: {
				text: `<span foreground="white" font="Prompt Bold 46" letter_spacing="2000">${tag}</span>`,
				fontfile: fileURLToPath(new URL('./assets/Prompt-Bold.ttf', import.meta.url)),
				rgba: true,
				dpi: 72
			}
		}).png().toBuffer();
		compositeLayers.push({ input: tagBuf, top: SIZE - 120, left: 60 })
	}
	compositeLayers.push({
		input: logoBuf,
		top: SIZE - logoH - 28,
		left: SIZE - logoW - 28,
	})
	return base.composite(compositeLayers).jpeg({ quality:90 }).toBuffer()
}

async function renderRedCard(headline) {
	const size = 1080
	const maxWidth = 900
	const maxHeight = 560
	const text = headline.replace(/[&<>]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[char])
	const logo = await sharp(fileURLToPath(new URL('./assets/LOGO.png', import.meta.url)))
		.resize(135,135,{fit:'inside'}).png().toBuffer()
	const {width:logoWidth} = await sharp(logo).metadata()
	for (const fontSize of [84,72,60,48]) {
		const {data,info} = await sharp({text:{
			text: '<span foreground="white">' + text + '</span>',
			font: 'Prompt Bold ' + fontSize,
			fontfile: fileURLToPath(new URL('./assets/Prompt-Bold.ttf', import.meta.url)),
			width:maxWidth, wrap:'word-char', align:'centre', rgba:true, dpi:72
		}}).png().toBuffer({resolveWithObject:true})
		if (info.height > maxHeight || info.width > maxWidth) continue
		return sharp({create:{width:size,height:size,channels:3,background:'#C8102E'}})
			.composite([
				{input:data,top:Math.floor((size-info.height)/2),left:Math.floor((size-info.width)/2)},
				{input:logo,top:70,left:Math.floor((size-logoWidth)/2)}
			]).jpeg({quality:90}).toBuffer()
	}
	throw new Error('Headline does not fit the card')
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
			for (const original of [title, ...summary.split('\n')]) {
				const { text } = await translator(original, { to:'th' })
				const line = humanizeThai(applyGlossary(cleanupText(text)))
				const numbers = t => (t.replace(/(\d),(?=\d{3}\b)/g,'$1').match(/\d+(?:\.\d+)?/g)||[]).sort().join('|')
				if (!/[ก-๙]/.test(line) || numbers(original) !== numbers(line)) throw new Error('Invalid translation')
				if (/\b(no(?!\.|\s+\d)|not|never|haven't|hasn't|won't)\b/i.test(original) && !/ไม่|ไม่มี|ไร้|ปฏิเสธ|ยังมิ/.test(line)) throw new Error('Missing negation')
				lines.push(line)
			}
			return [cleanupTitle(lines[0]), lines.slice(1).join('\n')]
		} catch (err) {
			if (attempt) console.warn('Skipping article after translation retry:', err.message)
		}
	}
	return null
}

export async function prepare(item, settings, { get = download, translator = translate } = {}) {
	if (!/^https?:\/\//i.test(item.link) || !URL.canParse(item.link)) return null
	const host = new URL(item.link).hostname.replace(/^www\./,'')
	const source = host === 'liverpoolfc.com' ? 'Liverpool FC' : DEFAULT_FEEDS.find(feed => new URL(feed.url).hostname.replace(/^www\./,'') === host)?.name || host.split('.')[0]
	let signal = AbortSignal.timeout(30000)
	let article
	async function loadArticle() {
		if (!article) {
			try { article = articleData(await get(item.link, signal, false), item.link) }
			catch (error) {
				console.warn('Article unavailable for image selection:', error.response?.status || error.code || error.name)
				article = { images:[], text:'' }
			}
		}
		return article
	}
	let body = cleanupText(item.description)
	if (body.length < 300 || !extractSummary(body, item.title)) {
		const full = cleanupText((await loadArticle()).text)
		if (full.length > body.length) body = full
	}
	let title = cleanupTitle(cleanupText(item.title))
	let summary = extractSummary(body, title)
	if (!title || !summary) return null
	if (!settings.disableAi) {
		const translated = await translateNews(title, summary, translator)
		if (!translated) return null
		;[title, summary] = translated
	}
	const normalize = t => t.replace(/[\s\p{P}]/gu,'')
	if (!title || !summary) return null
	const details = summary.split('\n').filter(p => normalize(p) !== normalize(title))
	if (!details.length) return null
	const label = status(item.title, host)
	const prefix = label === '📰 รายงานข่าว' ? '🔴 ' : label === '✅ สโมสรยืนยัน' ? '✅ ' : label + ' | '
	const narrative = settings.disableAi ? details.join('\n\n') : narrateThai(details.join('\n'))
	if (!settings.disableAi && title.length + narrative.length > 650) return null
	const caption = [prefix + title, narrative, 'ที่มา ' + source, '#Liverpool #LFC #ลิเวอร์พูล #คอบอลเดอะค็อป'].join('\n\n')
	let photo = null
	let imageStyle = 'text'
	if (settings.postAsPhoto !== false) {
		signal = AbortSignal.timeout(30000)
		const seen = new Set()
		const lead = body.split(/(?<=[.!?])\s+|\n/)[0]
		const tag = settings.addTextOnImage !== false ? category(item.title, host) : ''
		async function tryImages(images, limit) {
			for (const image of images) {
				if (signal.aborted || seen.size >= limit) break
				if (seen.has(image.url) || !matchesNewsImage(image, item.title, lead)) continue
				seen.add(image.url)
				try {
					const data = await get(image.url, signal, true)
					if (signal.aborted) break
					const result = await render(data, tag)
					if (result && !signal.aborted) {
						console.info('Image selected: matched article description')
						return result
					}
					console.info('Image skipped: unsupported dimensions or format')
				} catch (error) {
					console.info('Image skipped: download or render failed:', error.response?.status || error.code || error.name)
				}
			}
			return null
		}
		const rss = item.imageCandidates || []
		photo = await tryImages(rss, 2)
		if (!photo && !signal.aborted) {
			const page = await loadArticle()
			photo = await tryImages(imageCandidates([...page.images, ...rss],item.link), 5)
		}
		if (photo) imageStyle = 'article-photo'
		else {
			console.info('Red card selected:', signal.aborted ? 'image time budget exhausted' :
				seen.size ? 'matching images failed' : 'no image with matching description')
			try {
				photo = await renderRedCard(title)
				imageStyle = 'red-card'
			} catch (error) {
				console.warn('Red card rendering failed; using text:', error.message)
			}
		}
	}

	return { caption, photo, imageStyle }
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
			console.warn('Facebook rejected the image; using text')
			data = null
		}
	}
	if (!data) data = (await post(base + '/feed', { message, access_token:token }, {timeout:30000})).data
	if (!data?.post_id && !data?.id) throw new Error('Unknown publish result')
	return data.post_id || data.id
}
