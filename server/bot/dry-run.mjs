// Offline fixtures only. No database, Facebook or translation credentials.
import sharp from 'sharp'
import { prepare } from './story.mjs'
import { isLiverpoolNews } from './news.mjs'

const image = await sharp({create:{width:800,height:450,channels:3,background:'red'}}).jpeg().toBuffer()
const topics = [
	['Liverpool confirm friendly against Aston Villa', 'ลิเวอร์พูลยืนยันเกมอุ่นเครื่อง', 'The match will take place on Saturday afternoon.', 'ทีมจะลงสนามในช่วงบ่ายวันเสาร์'],
	['Liverpool linked with Alexander Isak', 'ลิเวอร์พูลมีข่าวเชื่อมโยงกับกองหน้า', 'No formal offer has been submitted so far.', 'ขณะนี้ยังไม่มีการยื่นข้อเสนออย่างเป็นทางการ'],
	['Liverpool injury update on Mohamed Salah', 'อัปเดตอาการบาดเจ็บของแข้งลิเวอร์พูล', 'Medical staff will assess the player again tomorrow.', 'ทีมแพทย์จะประเมินอาการอีกครั้งในวันพรุ่งนี้'],
	['Liverpool agree new contract for Alisson Becker', 'ลิเวอร์พูลประกาศต่อสัญญา', 'The goalkeeper has signed a two-year extension.', 'ผู้รักษาประตูรายนี้ขยายสัญญาออกไปอีกสองปี'],
	['Liverpool train before away game', 'ลิเวอร์พูลเตรียมตัวก่อนเกมเยือน', 'The squad trained together on Wednesday morning.', 'นักเตะลงซ้อมร่วมกันเมื่อเช้าวันพุธ']
]
console.log('Offline simulated news and translations')
const descriptions = ['Liverpool team against Aston Villa','Alexander Isak at Newcastle','Mohamed Salah on the pitch','Alisson Becker on the pitch','Liverpool training']
for (const [index,[title, th, description, body]] of topics.entries()) {
	const alt = descriptions[index]
	for (const mode of ['rss','article','broken','none']) {
		const item = { title, description, link:'https://www.liverpoolfc.com/example', imageCandidates:mode === 'none' ? [] : [{url:'https://example.org/first.jpg',descriptions:[alt]}] }
		const story = isLiverpoolNews(item) && await prepare(item, {}, {
			translator: async t => ({ text:t === title ? th : body }),
			get: async (url, signal, photo) => {
				if (!photo) return mode === 'article' ? '<article><img src="/second.jpg" alt="' + alt + '"></article>' : ''
				if (mode === 'rss' || url.endsWith('second.jpg')) return image
				throw Error('Broken image')
			}
		})
		if (!story || story.imageStyle !== (['rss','article'].includes(mode) ? 'article-photo' : 'red-card')) throw Error(title + mode)
		console.log(mode, story.imageStyle, story.caption)
	}
}
