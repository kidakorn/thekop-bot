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

	// Collapse adjacent duplicate tokens ("ลิเวอร์พูล ลิเวอร์พูล" → "ลิเวอร์พูล")
	t = t.replace(/([\u0E00-\u0E7Fa-zA-Z]+)\s+\1/g, '$1')

	// Limit "ลิเวอร์พูล" mentions: keep the first two, then rotate aliases.
	const aliases = ['หงส์แดง', 'ทีม']
	let count = 0
	let aliasIdx = 0
	t = t.replace(/ลิเวอร์พูล/g, () => {
		count++
		if (count <= 2) return 'ลิเวอร์พูล'
		return aliases[aliasIdx++ % aliases.length]
	})

	return t
}

// Fix literal machine-translation phrasings into natural Thai.
const PHRASE_FIXES = [
	[/ตามรายงานของ/g, 'มีรายงานว่า'],
	[/เป็นที่เชื่อว่า/g, 'คาดว่า'],
	[/เชื่อกันว่า/g, 'คาดว่า'],
	[/มีรายงานว่าตาม/g, 'มีรายงานว่า'],
	[/จะได้ลงเล่น/g, 'จะลงสนาม'],
	[/ผลการสแกน/g, 'ผลตรวจ'],
	[/การประเมินทางการแพทย์/g, 'การตรวจร่างกาย'],
	[/ถูกตัดชื่อออก/g, 'หมดสิทธิ์ลงสนาม'],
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

// Preserve sentence order and paragraph breaks without inventing transitions.
export function narrateThai(text) {
	const parts = text.trim().split(/\n+|(?<=[.!?])\s+/).filter(Boolean)
	return [...new Set(parts)].slice(0, 3).join('\n\n')
}
