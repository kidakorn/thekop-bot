import React from 'react'
import { Play, Sun, Moon, RefreshCw } from 'lucide-react'
import type { ActivePage } from '@/app/page'

interface TopbarProps {
  activePage: ActivePage
  isMobile: boolean
  theme: 'light' | 'dark'
  toggleTheme: () => void
  clock: string
  handleRefresh: () => void
  triggeringNews: boolean
  handleTriggerNews: () => void
}

export default function Topbar({
  activePage,
  isMobile,
  theme,
  toggleTheme,
  clock,
  handleRefresh,
  triggeringNews,
  handleTriggerNews
}: TopbarProps) {
  const titles = {dashboard:'ภาพรวม', feeds:'แหล่งข่าว', analytics:'วิเคราะห์', affiliate:'สินค้าและรายได้', settings:'ตั้งค่า'}
  return <header className="controlbar">
    <h1>{titles[activePage]}</h1>
    {!isMobile && <time>{clock} · กรุงเทพฯ</time>}
    <button aria-label="เปลี่ยนธีม" onClick={toggleTheme}>{theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button>
    <button aria-label="รีเฟรชข้อมูล" onClick={handleRefresh}><RefreshCw size={18}/></button>
    {activePage==='dashboard' && <button className="action-red" onClick={handleTriggerNews} disabled={triggeringNews}>
      <Play size={15}/>{triggeringNews?'กำลังส่ง':'รันข่าวทันที'}
    </button>}
  </header>
}
