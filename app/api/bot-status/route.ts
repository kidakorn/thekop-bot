import { NextResponse } from 'next/server'
import prisma from '@/lib/db'
import { auth } from '@/lib/auth'

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diffMs / 60000)
  if (min < 1) return 'ไม่กี่วินาทีที่แล้ว'
  if (min < 60) return `${min} นาทีที่แล้ว`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} ชั่วโมงที่แล้ว`
  const day = Math.floor(hr / 24)
  return `${day} วันที่แล้ว`
}

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const setting = await prisma.setting.findUnique({
      where: { key: 'last_bot_run' }
    })

    if (!setting) {
      return NextResponse.json(
        { at: null, ok: null, stale: true, agoText: 'ยังไม่มีประวัติการรัน' },
        { status: 200 }
      )
    }

    let parsed: { at?: string; ok?: boolean; message?: string }
    try {
      parsed = JSON.parse(setting.value)
    } catch {
      parsed = { at: setting.value, ok: true, message: '' }
    }

    const at = parsed.at || null
    const stale = at == null || Date.now() - new Date(at).getTime() > 90 * 60 * 1000

    return NextResponse.json(
      {
        at,
        ok: parsed.ok ?? true,
        message: parsed.message || '',
        stale,
        agoText: at ? timeAgo(at) : 'ยังไม่มีประวัติการรัน',
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('Bot status API error:', error)
    return NextResponse.json({ error: 'Failed to fetch bot status' }, { status: 500 })
  }
}
