import Image from 'next/image'
import { LayoutDashboard, Rss, Activity, ShoppingBag, Settings, LogOut, PanelLeft } from 'lucide-react'
import { signOut } from 'next-auth/react'
import type { ActivePage } from '@/app/page'

const links = [
  ['dashboard','ภาพรวม',LayoutDashboard], ['feeds','แหล่งข่าว',Rss],
  ['analytics','วิเคราะห์',Activity], ['affiliate','สินค้า',ShoppingBag], ['settings','ตั้งค่า',Settings],
] as const

export default function Sidebar({ activePage, setActivePage, collapsed, toggle }: {
  activePage:ActivePage
  setActivePage:(page:ActivePage)=>void
  collapsed:boolean
  toggle:()=>void
}) {
  return <nav aria-label="เมนูหลัก" className={collapsed?'rail compact':'rail'}>
    <div className="brand"><Image width={38} height={38} src="/brand.png" alt=""/><strong>The Kop Bot</strong></div>
    {links.map(([id,label,Icon])=><button key={id} title={label} aria-label={label}
      aria-current={id===activePage?'page':undefined} onClick={()=>{ setActivePage(id); window.scrollTo(0,0) }}>
      <Icon size={20}/><span>{label}</span>
    </button>)}
    <button className="desktop" onClick={toggle} aria-label="ย่อหรือขยายเมนู" aria-expanded={!collapsed}><PanelLeft size={19}/><span>ย่อเมนู</span></button>
    <button className="desktop" aria-label="ออกจากระบบ" onClick={()=>signOut({callbackUrl:'/login'})}><LogOut size={19}/><span>ออกจากระบบ</span></button>
  </nav>
}
