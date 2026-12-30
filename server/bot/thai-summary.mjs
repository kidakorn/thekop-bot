// ─── Thai summary post-processing helpers ─────────────────────────────────────
// Applied AFTER machine translation (google-translate-api-x) to make the output
// read like a natural, human-written Thai news summary instead of a literal
// word-for-word translation.

const KNOWN_SOURCES = [
	'Liverpool Echo', 'BBC Sport', 'This Is Anfield', 'Anfield Watch',
	'Empire of the Kop', 'The Kop Times', 'Anfield Index',
	'Sky Sports', 'The Athletic', 'ESPN', 'Goal', 'The Mirror',
	'Daily Mirror', 'Daily Express', 'Daily Mail', 'The Guardian', 'talkSPORT',
]

function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Strip a trailing source attribution from a translated headline
// (e.g. "ลิเวอร์พูลเตรียมเซ็นสัญญา — Liverpool Echo").
export function cleanupTitle(text) {
	if (!text) return ''
	let t = String(text).trim()
	for (const src of KNOWN_SOURCES) {
		const re = new RegExp(`\\s*[—–|\\-]\\s*${escapeRegex(src)}\\s*$`, 'i')
		t = t.replace(re, '').trim()
	}
	return t
}

// Collapse duplicate adjacent tokens and reduce over-repeated team names so the
// caption doesn't repeat the same word in every sentence.
export function reduceWordRepetition(text) {
	if (!text) return ''
	let t = String(text)

	t = t.replace(/(ลิเวอร์พูล|หงส์แดง|ทีม|สโมสร|ล่าสุด|รายงานว่า)\s+\1(?=\s|$)/g, '$1')
	return t
}

// Fix literal machine-translation phrasings into natural Thai.
const PHRASE_FIXES = [
	[/มีรายงานรายงานว่า/g, 'มีรายงานว่า'],
	[/ในขณะนี้/g, 'ตอนนี้'],
	[/ในช่วงสุดสัปดาห์นี้/g, 'สุดสัปดาห์นี้'],
	[/มีความเป็นไปได้ที่(.{1,45}?)จะ/g, '$1อาจ'],
	[/ได้ทำการ/g, ''],
	[/กำลังอยู่ในระหว่างการ/g, 'กำลัง'],
	[/ยังคงต้องรอ/g, 'ยังต้องรอ'],
	[/ได้รับบาดเจ็บที่บริเวณ/g, 'เจ็บที่'],
	[/ทำประตูได้สำเร็จ/g, 'ยิงได้'],
	[/เป็นที่เชื่อว่า/g, 'คาดว่า'],
	[/เชื่อกันว่า/g, 'คาดว่า'],
	[/มีรายงานว่าตาม/g, 'มีรายงานว่า'],
	[/จะได้ลงเล่น/g, 'จะลงสนาม'],
	[/ผลการสแกน/g, 'ผลตรวจ'],
	[/การประเมินทางการแพทย์/g, 'การตรวจร่างกาย'],
]

export function humanizeThai(text) {
	if (!text) return ''
	let t = String(text).trim()
	t = t.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{3,}/g, '\n\n')

	for (const [re, rep] of PHRASE_FIXES) {
		t = t.replace(re, rep)
	}

	t = reduceWordRepetition(t)
	return t.trim()
}

// Translate sentences independently so Thai punctuation cannot erase breaks.
export function narrateThai(text) {
	const unique = [...new Set(text.split('\n').map(s=>s.trim().replace(/(?<=[ก-๙])\.$/, '')).filter(Boolean))]
	if (unique.length === 3 && unique[0].length + unique[1].length <= 155) {
		return unique[0] + ' ' + unique[1] + '\n\n' + unique[2]
	}
	return unique.join('\n\n')
}
