// Offline fixtures only. No database, Facebook or translation credentials.
import sharp from 'sharp'
import { prepare } from './story.mjs'
import { isLiverpoolNews } from './news.mjs'

const image = await sharp({create:{width:800,height:450,channels:3,background:'red'}}).jpeg().toBuffer()
const topics = [
	['Liverpool confirm friendly', 'ลิเวอร์พูลยืนยันเกมอุ่นเครื่อง', 'The match will take place on Saturday afternoon.', 'ทีมจะลงสนามในช่วงบ่ายวันเสาร์'],
	['Liverpool linked with striker', 'ลิเวอร์พูลมีข่าวเชื่อมโยงกับกองหน้า', 'No formal offer has been submitted so far.', 'ขณะนี้ยังไม่มีการยื่นข้อเสนออย่างเป็นทางการ'],
	['Liverpool injury update', 'อัปเดตอาการบาดเจ็บของแข้งลิเวอร์พูล', 'Medical staff will assess the player again tomorrow.', 'ทีมแพทย์จะประเมินอาการอีกครั้งในวันพรุ่งนี้'],
	['Liverpool announce new contract', 'ลิเวอร์พูลประกาศต่อสัญญา', 'The goalkeeper has signed a two-year extension.', 'ผู้รักษาประตูรายนี้ขยายสัญญาออกไปอีกสองปี'],
	['Liverpool prepare for away game', 'ลิเวอร์พูลเตรียมตัวก่อนเกมเยือน', 'The squad trained together on Wednesday morning.', 'นักเตะลงซ้อมร่วมกันเมื่อเช้าวันพุธ']
]
console.log('Offline simulated news and translations')
for (const [title, th, description, body] of topics) {
	for (const mode of ['rss','article','broken','none']) {
		const item = { title, description, link:'https://www.liverpoolfc.com/example', imageCandidates:mode === 'none' ? [] : ['https://example.org/first.jpg'] }
		const story = isLiverpoolNews(item) && await prepare(item, {}, {
			translator: async t => ({ text:t === title ? th : body }),
			get: async (url, signal, photo) => {
				if (!photo) return mode === 'article' ? '<meta property="og:image" content="/second.jpg">' : ''
				if (mode === 'rss' || url.endsWith('second.jpg')) return image
				throw Error('Broken image')
			}
		})
		if (!story || Boolean(story.photo) !== ['rss','article'].includes(mode)) throw Error(title + mode)
		console.log(mode, story.photo ? 'PHOTO' : 'TEXT', story.caption)
	}
}
