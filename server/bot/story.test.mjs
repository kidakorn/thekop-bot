import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import axios from 'axios'
import { fetchNews, DEFAULT_RSS_FEEDS, isLiverpoolNews, sameStory, parseRSS } from './news.mjs'
import { prepare, articleData, publish } from './story.mjs'

const item = { link:'https://example.org/news', title:'Liverpool linked with striker', description:'The club have not made an official bid yet.' }
const get = async () => ''
const translator = async t => ({text:t === item.title ? 'ลิเวอร์พูลมีข่าวสนใจกองหน้า' : 'สโมสรยังไม่ได้ยื่นข้อเสนอ'})
test('club and first team context', () => {
	assert.ok(isLiverpoolNews(item))
	for (const title of ['Liverpool Women win','Liverpool U21 play','Former Liverpool winger joins Milan','Reds win','Slot speaks','Liverpool city council meets']) assert.ok(!isLiverpoolNews({title}))
	assert.ok(sameStory('Liverpool agree deal for new striker','Reds agree deal for new striker'))
	assert.ok(!sameStory('Liverpool target new striker','Liverpool sign new striker'))
})
test('RSS, relative URLs and structured data', () => {
	const [news] = parseRSS('<item><title>Liverpool</title><link>https://example.org/a</link><media:content url="/a.jpg"/><enclosure url="/b.jpg"/><media:thumbnail url="/logo.jpg"/></item>')
	assert.deepEqual(news.imageCandidates,['https://example.org/a.jpg','https://example.org/b.jpg'])
	const page = articleData('<script type="application/ld+json">{"@type":"NewsArticle","image":{"url":"/c.jpg"}}</script><article><img data-srcset="/d.jpg 900w"></article><footer><img src="/ad"></footer>',item.link)
	assert.deepEqual(page.images,['https://example.org/c.jpg','https://example.org/d.jpg'])
})
test('Thai rumor, attribution, no duplicate headline or URL', async () => {
	const {caption,photo} = await prepare(item,{}, {get,translator})
	assert.match(caption,/ข่าวลือ/)
	assert.match(caption,/ที่มา example\n/)
	assert.doesNotMatch(caption,/https:|example\.org/)
	assert.equal(photo,null)
	assert.equal(await prepare(item,{}, {get,translator:async () => ({text:'ยังไม่เหมือนกัน'})}), null)
})
test('translation fails twice then skips',async () => {
	let calls = 0
	assert.equal(await prepare(item,{}, {get,translator:async () => { calls++; throw Error('offline') }}),null)
	assert.equal(calls,2)
})
test('image validation, limit and text mode',async () => {
	const images = Array.from({length:8},(_,i) => 'https://example.org/' + i)
	let tries = 0
	const tiny = await sharp({create:{width:10,height:10,channels:3,background:'red'}}).jpeg().toBuffer()
	for (const enabled of [true,false]) {
		const story = await prepare({...item,imageCandidates:images},{postAsPhoto:enabled},{translator,get:async (url,signal,photo) => {
			if (!photo) return ''
			tries++
			return tiny
		}})
		assert.equal(story.photo,null)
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
		const {photo,caption} = await prepare({...item,imageCandidates:['https://example.org/test.jpg']},{addTextOnImage},{translator,get: async (_,signal,isPhoto) => isPhoto ? image : ''})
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
