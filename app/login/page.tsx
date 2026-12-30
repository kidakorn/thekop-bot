'use client'

import { useState, useEffect, type FormEvent } from 'react'
import { signIn } from 'next-auth/react'
import Image from 'next/image'
import { Eye, EyeOff, ArrowRight, LoaderCircle } from 'lucide-react'

export default function Login() {
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { document.documentElement.classList.toggle('dark', localStorage.theme === 'dark') }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await signIn('credentials', { username:data.get('username'), password:data.get('password'), redirect:false })
      if (result?.ok && !result.error) { location.replace('/'); return }
      setError('เข้าสู่ระบบไม่ได้ ตรวจสอบชื่อผู้ใช้และรหัสผ่าน หากลองหลายครั้งให้รอ 10 นาที')
    } catch { setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง') }
    setBusy(false)
  }
  return <main className="signin">
    <form onSubmit={submit} className="access">
      <Image src="/brand.png" width={64} height={64} alt="" priority />
      <h1>The Kop Bot</h1><p>เข้าสู่ระบบสำหรับผู้ดูแลเพจ</p>
      <label htmlFor="user">ชื่อผู้ใช้</label>
      <input id="user" name="username" autoComplete="username" autoCapitalize="none" required placeholder="admin"/>
      <label htmlFor="pass">รหัสผ่าน</label>
      <div className="passbox">
        <input id="pass" name="password" type={visible?'text':'password'} autoComplete="current-password" required/>
        <button type="button" aria-label={visible?'ซ่อนรหัสผ่าน':'แสดงรหัสผ่าน'} onClick={()=>setVisible(!visible)}>
          {visible?<EyeOff size={19}/>:<Eye size={19}/>}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="action-red" disabled={busy}>{busy?'กำลังตรวจสอบ':'เข้าสู่ระบบ'} {busy?<LoaderCircle className="animate-spin"/>:<ArrowRight size={18}/>}</button>
    </form>
    <small>YOU’LL NEVER WALK ALONE</small>
  </main>
}
