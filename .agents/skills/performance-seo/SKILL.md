# PERFORMANCE & SEO SKILLS — The Kop Bot

> แนวทางให้แอพเร็ว + SEO ดี

---

## 1. Image Optimization
- โค้ดเดิมใช้ `<img>` ตรงๆ ในบางที่ (favicon, avatar) — ถ้าเป็นรูปสำคัญให้พิจารณา `next/image`
- รูปที่บอทสร้างใช้ `sharp` ฝั่ง server (1080×1080, quality 90)

## 2. SEO & Metadata (App Router)
- Metadata หลักอยู่ที่ `app/layout.tsx` (`export const metadata`)
- Dashboard/Login เป็นแอพ internal (login-protected) — SEO ไม่ใช่ประเด็นหลัก

## 3. Bundle Size
- หลีกเลี่ยง lib หนัก (ใช้ `date-fns` ไม่ใช่ `moment`)
- Chart ใช้ `recharts` (โหลดเฉพาะหน้าที่ใช้ Analytics/Affiliate)

## 4. Data Fetching
- ใช้ SWR `refreshInterval` (posts/stats 30s) — อย่า poll ถี่เกินจำเป็น
- API route ควร query เฉพาะ field ที่ต้องใช้ (`select`)
