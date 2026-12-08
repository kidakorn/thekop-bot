'use client'

import useSWR from 'swr'
import { Activity } from 'lucide-react'

const fetcher = (url: string) => fetch(url).then(r => r.json())

interface BotStatusData {
  at: string | null
  ok: boolean | null
  message?: string
  stale: boolean
  agoText: string
}

export default function BotStatus() {
  const { data, isLoading } = useSWR<BotStatusData>('/api/bot-status', fetcher, { refreshInterval: 60000 })

  if (isLoading || !data) {
    return (
      <div className="table-card" style={{ padding: '12px 16px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)' }}>
        <Activity size={16} />
        <span style={{ fontSize: 13 }}>กำลังโหลดสถานะบอท...</span>
      </div>
    )
  }

  const never = data.at == null
  let dot = '#16a34a'
  let text = 'บอททำงานปกติ'

  if (never) {
    dot = '#9ca3af'
    text = 'บอทยังไม่เคยรัน'
  } else if (!data.ok) {
    dot = '#dc2626'
    text = 'การทำงานล่าสุดล้มเหลว'
  } else if (data.stale) {
    dot = '#d97706'
    text = 'บอทไม่ได้รันมานานเกิน 90 นาที (เช็ค GitHub Actions)'
  }

  return (
    <div className="table-card" style={{ padding: '12px 16px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 9, height: 9, borderRadius: '50%', background: dot, flexShrink: 0, display: 'inline-block' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-strong)' }}>{text}</span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {never ? 'ยังไม่มีประวัติการรัน' : `รันล่าสุด: ${data.agoText}`}
        </span>
      </div>
    </div>
  )
}
