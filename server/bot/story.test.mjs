import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import axios from 'axios'
import { fetchNews, DEFAULT_RSS_FEEDS, isLiverpoolNews, sameStory, parseRSS } from './news.mjs'
import { prepare, articleData, publish } from './story.mjs'

const item = { link:'https://example.org/news', title:'Liverpool linked with striker', description:'The club have not made an official bid yet.' }
const get = async () => ''
const translator = async t => ({text:t === item.title ? 'ลิเวอร์พูลมีข่าวสนใจกองหน้า' : 'สโมสรยังไม่ได้ยื่นข้อเสนอ'})
const transfer = {...item,title:'Liverpool linked with Alexander Isak'}
const isakImage = {url:'https://example.org/isak.jpg',descriptions:['Alexander Isak in a Newcastle shirt']}
test('club and first team context', () => {
	assert.ok(isLiverpoolNews(item))
	for (const title of ['Liverpool Women win','Liverpool U21 play','Former Liverpool winger joins Milan','Reds win','Slot speaks','Liverpool city council meets']) assert.ok(!isLiverpoolNews({title}))
	assert.ok(sameStory('Liverpool agree deal for new striker','Reds agree deal for new striker'))
	assert.ok(!sameStory('Liverpool target new striker','Liverpool sign new striker'))
})
test('RSS, relative URLs and structured data', () => {
	const [news] = parseRSS('<item><title>Liverpool</title><link>https://example.org/a</link><media:content url="/a.jpg"><media:description>Mohamed Salah in training</media:description></media:content><enclosure url="/b.jpg"/><media:thumbnail url="/logo.jpg"/></item>')
	assert.deepEqual(news.imageCandidates[0].descriptions,['Mohamed Salah in training'])
	assert.deepEqual(news.imageCandidates.map(image=>image.url),['https://example.org/a.jpg','https://example.org/b.jpg'])
	const page = articleData('<script type="application/ld+json">{"@type":"NewsArticle","image":{"url":"/c.jpg"}}</script><article><img data-srcset="/d.jpg 900w"></article><footer><img src="/ad"></footer>',item.link)
	assert.deepEqual(page.images.map(image=>image.url),['https://example.org/c.jpg','https://example.org/d.jpg'])
})
test('Thai rumor, attribution, no duplicate headline or URL', async () => {
	const {caption,photo} = await prepare(item,{}, {get,translator})
	assert.match(caption,/ข่าวลือ/)
	assert.match(caption,/ที่มา example\n/)
	assert.doesNotMatch(caption,/https:|example\.org/)
	assert.ok(Buffer.isBuffer(photo))
	assert.equal(await prepare(item,{}, {get,translator:async () => ({text:'ยังไม่เหมือนกัน'})}), null)
})
test('translation fails twice then skips',async () => {
	let calls = 0
	assert.equal(await prepare(item,{}, {get,translator:async () => { calls++; throw Error('offline') }}),null)
	assert.equal(calls,2)
})
test('image validation, limit and text mode',async () => {
	const images = Array.from({length:8},(_,i) => ({...isakImage,url:'https://example.org/' + i}))
	let tries = 0
	const tiny = await sharp({create:{width:10,height:10,channels:3,background:'red'}}).jpeg().toBuffer()
	for (const enabled of [true,false]) {
		const story = await prepare({...transfer,imageCandidates:images},{postAsPhoto:enabled,disableAi:true},{get:async (url,signal,photo) => {
			if (!photo) return ''
			tries++
			return tiny
		}})
		assert.equal(story.imageStyle,enabled ? 'red-card' : 'text')
		assert.equal(tries,5)
	}
})
test('text request has no link, rejected photo falls back once',async () => {
	for (const photo of [null,Buffer.from('image')]) {
		let calls = 0
		const id = await publish('page','token','caption',photo,async (url,body) => {
			calls++
			if (url.endsWith('/photos')) throw Object.assign(Error(),{response:{status:400,data:{error:{code:324}}}})
			assert.deepEqual(body,{message:'caption',access_token:'token'})
			return {data:{id:'ok'}}
		})
		assert.equal(id,'ok')
		assert.equal(calls,photo ? 2 : 1)
	}
})
test('ambiguous photo failure never retries',async () => {
	let calls = 0
	await assert.rejects(publish('page','token','caption',Buffer.from('image'),async () => {calls++; throw Error('timeout')}))
	assert.equal(calls,1)
})

test('square photo includes fade, logo and optional category, returns post ID',async () => {
	const image = await sharp({create:{width:800,height:450,channels:3,background:'red'}}).jpeg().toBuffer()
	for (const addTextOnImage of [true,false]) {
		const {photo,caption} = await prepare({...transfer,imageCandidates:[isakImage]},{disableAi:true,addTextOnImage},{get: async (_,signal,isPhoto) => isPhoto ? image : ''})
		const meta = await sharp(photo).metadata()
		assert.deepEqual([meta.width,meta.height],[1080,1080])
		const region = (left,top,width,height) => sharp(photo).extract({left,top,width,height}).raw().toBuffer()
		const top = await region(540,5,1,1)
		const bottom = await region(540,1070,1,1)
		assert.ok(top[0] > 240 && bottom[0] < 25)
		const hasWhite = buf => buf.some((v,i) => i%3 === 1 && v > 200)
		assert.ok(hasWhite(await region(870,870,180,180)))
		assert.equal(hasWhite(await region(50,950,500,100)),addTextOnImage)
		assert.equal(await publish('page','token',caption,photo,async url => {
			assert.match(url,/\/photos$/)
			return {data:{id:'photo',post_id:'post'}}
		}),'post')
	}
})

test('failed feed does not interrupt default or custom RSS sources',async t => {
	const feeds = [...DEFAULT_RSS_FEEDS,'https://example.org/owner-feed']
	const get = t.mock.method(axios,'get',async url => {
		if (url===feeds[2]) throw Error('Simulated HTTP 403')
		return {data:'<rss><channel><item><title>Liverpool confirm signing</title><link>'+url+'</link></item></channel></rss>'}
	})
	const result = await fetchNews(feeds)
	assert.equal(get.mock.callCount(),8)
	assert.deepEqual(result.map(item=>item.link),feeds.filter(url=>url!==feeds[2]))
})

test('caption keeps the lead, fee, caveat and next step ahead of filler',async () => {
	const lines = [
		['Liverpool linked with new forward','ลิเวอร์พูลมีข่าวสนใจกองหน้ารายใหม่'],
		['The club are monitoring a forward valued at £45 million.', 'ลิเวอร์พูลกำลังติดตามฟอร์มกองหน้าที่มีค่าตัว 45 ล้านปอนด์'],
		['Fans have discussed this story on social media.', 'แฟนบอลพูดถึงเรื่องนี้'],
		['No official bid has been submitted yet.', 'ยังไม่มีการยื่นข้อเสนออย่างเป็นทางการ'],
		['Talks will resume next week.', 'ทั้งสองฝ่ายจะกลับมาเจรจากันสัปดาห์หน้า']
	]
	const story = await prepare({...item,title:lines[0][0],description:lines.slice(1).map(x=>x[0]).join(' ')},
		{postAsPhoto:false},{get,translator:async t=>({text:new Map(lines).get(t)})})
	assert.match(story.caption,/ข่าวลือ.*\n\n.*45 ล้านปอนด์ ยังไม่มีการยื่นข้อเสนออย่างเป็นทางการ\n\nทั้งสองฝ่าย/)
	assert.doesNotMatch(story.caption,/แฟนบอล/)
	assert.ok(story.caption.length<350)
})
test('reject a missing negative or changed amount',async ()=>{
	for (const text of ['ยื่นข้อเสนอ 45 ล้านปอนด์แล้ว','ยังไม่ได้ยื่นข้อเสนอ 54 ล้านปอนด์']) {
		const story=await prepare({...item,description:'No bid worth £45 million has been made.'},{postAsPhoto:false},
			{get,translator:async t=>({text:t===item.title?'ลิเวอร์พูลสนใจกองหน้า':text})})
		assert.equal(story,null)
	}
})

test('article with no RSS picture uses a matching photo, otherwise a red card', async () => {
	const image = await sharp({create:{width:800,height:450,channels:3,background:'blue'}}).jpeg().toBuffer()
	const source = {...transfer,link:'https://www.anfieldwatch.co.uk/liverpool-fc/news/example/'}
	for (const [html,expected] of [
		['<meta property="og:image" content="/photo.jpg"><meta property="og:image:alt" content="Alexander Isak in a Newcastle shirt">','article-photo'],
		['<article><figure><picture><source srcset="/photo.jpg 800w"><img src="/thumb.jpg"></picture><figcaption>Alexander Isak during a Newcastle match</figcaption></figure></article>','article-photo'],
		['<meta property="og:image" content="/photo.jpg">','red-card'],
		['<article><img src="/photo.jpg" alt="Liverpool linked with Alexander Isak"></article>','red-card'],
		['<article><img src="/photo.jpg" alt="Anthony Gordon in a Liverpool shirt"></article>','red-card'],
		['<article><aside><img src="/photo.jpg" alt="Alexander Isak"></aside></article>','red-card']
	]) {
		let downloads = 0
		const story = await prepare(source, {disableAi:true}, {get:async (_,signal,photo) => {
			if (!photo) return html
			downloads++
			return image
		}})
		assert.equal(story.imageStyle,expected)
		assert.equal(downloads,expected==='article-photo' ? 1 : 0)
		assert.match(story.caption,/have not made an official bid/)
		const meta = await sharp(story.photo).metadata()
		assert.deepEqual([meta.width,meta.height],[1080,1080])
		if (expected==='red-card') {
			const [r,g,b] = await sharp(story.photo).extract({left:0,top:0,width:1,height:1}).raw().toBuffer()
			assert.ok(Math.abs(r-200)<5 && Math.abs(g-16)<5 && Math.abs(b-46)<5)
		}
	}
})

test('verified photo of Liverpool playing the opponent in the story', async () => {
	const image = await sharp({create:{width:800,height:450,channels:3,background:'blue'}}).jpeg().toBuffer()
	const match = {...item,title:'Liverpool beat Aston Villa',description:'The Reds secured three points with two late goals.'}
	const story = await prepare(match,{disableAi:true},{get:async (_,signal,photo) => photo ? image :
		'<article><img src="/match.jpg" alt="Liverpool players celebrate against Aston Villa"></article>'})
	assert.equal(story.imageStyle,'article-photo')
	const opponentOnly = await prepare(match,{disableAi:true},{get:async (_,signal,photo) => photo ? image :
		'<article><img src="/match.jpg" alt="Aston Villa players celebrate"></article>'})
	assert.equal(opponentOnly.imageStyle,'red-card')
})

test('download failure falls back to red card and keeps Thai caption', async () => {
	const story = await prepare({...transfer,imageCandidates:[isakImage]}, {}, {
		translator:async t=>({text:t===transfer.title?'ลิเวอร์พูลสนใจ อเล็กซานเดอร์ อิซัค':'ยังไม่ได้ยื่นข้อเสนอ'}),
		get:async (_,signal,photo) => {
			if (photo) throw new Error('CDN unavailable')
			return ''
		}
	})
	assert.equal(story.imageStyle,'red-card')
	assert.match(story.caption,/ยังไม่ได้ยื่นข้อเสนอ/)
	const id = await publish('page','token',story.caption,story.photo,async (url,body) => {
		assert.match(url,/\/photos$/)
		assert.ok(body.getBuffer().includes(Buffer.from(story.caption)))
		return {data:{post_id:'card-post'}}
	})
	assert.equal(id,'card-post')
})
