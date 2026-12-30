import TutorialModal from '../settings/TutorialModal'
import { useState } from 'react'
import { useSettings, type SettingsData } from '@/hooks/useSettings'
import { Trash2 } from 'lucide-react'

export default function RssFeedsTab() {
  const {settingsData,settingsError,mutateSettings} = useSettings()
  const [tutorial,setTutorial] = useState(false)
  const [saving,setSaving] = useState(false)
  const [message,setMessage] = useState('')
  if (settingsError) return <p role="alert">โหลดแหล่งข่าวไม่ได้ กรุณารีเฟรชอีกครั้ง</p>
  if (!settingsData) return <div className="loading-strip"/>
  const feeds = settingsData.rss_feeds ?? []
  const count = feeds.filter(f=>f.isActive!==false).length
  async function save(next:SettingsData['rss_feeds']) {
    setSaving(true)
    try {
      const response = await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rss_feeds:next})})
      if (!response.ok) throw Error()
      await mutateSettings()
      setMessage('บันทึกแหล่งข่าวแล้ว')
      return true
    } catch { setMessage('บันทึกไม่สำเร็จ กรุณารีเฟรชแล้วลองใหม่') }
    finally { setSaving(false) }
  }
  return <section className="sources">
    <button style={{marginBottom:16}} onClick={()=>setTutorial(true)}>วิธีหาลิงก์ RSS</button>
    <TutorialModal type="rss" isOpen={tutorial} onClose={()=>setTutorial(false)}/>
    <form onSubmit={async e=>{
      e.preventDefault()
      const form=e.currentTarget
      const data=new FormData(form)
      const name=String(data.get('name')).trim(), url=String(data.get('url')).trim()
      if (!name || !/^https?:\/\//i.test(url) || feeds.some(f=>f.url===url)) return setMessage('ตรวจสอบชื่อและ URL ที่ไม่ซ้ำ')
      if(await save([...feeds,{name,url,isActive:true}])) form.reset()
    }}>
      <input name="name" placeholder="ชื่อเว็บไซต์" aria-label="ชื่อเว็บไซต์" required/>
      <input name="url" placeholder="https://example.com/rss" aria-label="RSS URL" type="url" required/>
      <button className="action-red" disabled={saving}>เพิ่มแหล่งข่าว</button>
    </form>
    <p role="status">{message}</p>
    <h2>RSS ที่เลือก {count} / {feeds.length}</h2>
    {!count && <p>เมื่อปิดทุกรายการ บอตจะใช้แหล่งข่าวเริ่มต้นทั้ง 7 แห่ง</p>}
    {feeds.map((feed,i)=><div className="source-row" key={feed.url+i}>
      <div><strong>{feed.name}</strong><p>{feed.url}</p></div>
      <label><input type="checkbox" disabled={saving} checked={feed.isActive!==false} onChange={()=>save(feeds.map((f,j)=>i===j?{...f,isActive:f.isActive===false}:f))}/> {feed.isActive===false?'ปิด':'เปิด'}</label>
      <button aria-label={'ลบ '+feed.name} title={feeds.length===1?'ปิดแหล่งสุดท้ายแทนการลบ':'ลบ'} disabled={saving||feeds.length===1} onClick={()=>confirm('ลบ '+feed.name+'?') && save(feeds.filter((_,j)=>j!==i))}><Trash2 size={17}/></button>
    </div>)}
  </section>
}
