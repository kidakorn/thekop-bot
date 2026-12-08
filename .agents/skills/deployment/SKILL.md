# DEPLOYMENT & CI/CD SKILLS — The Kop Bot

> กฎเรื่อง environment, build, และ infrastructure

---

## 1. สถาปัตยกรรมการ Deploy (สำคัญ)
- **แอพ (Next.js):** Deploy บน **Vercel** (auto-deploy เมื่อ push ไป `main`)
- **บอทโพสต์ข่าว:** รันบน **GitHub Actions** (`.github/workflows/bot.yml`) — cron ทุก 30 นาที + manual trigger
- ดังนั้น secret ต้องตั้งใน **2 ที่**: Vercel Env (แอพ) + GitHub Actions Secrets (บอท)

## 2. Environment Variables
- Required: `DATABASE_URL`, `NEXTAUTH_SECRET`
- อื่นๆ: `GITHUB_PAT`, `GOOGLE_CLIENT_ID/SECRET`, `NEXTAUTH_URL` (production), `ALLOW_REGISTRATION` (optional)
- แม่แบบ: `.env.example` — ห้าม commit `.env` (อยู่ใน `.gitignore`)
- `NEXTAUTH_URL` local = `http://localhost:3000` (Next.js ใช้ port 3000; `PORT` ใน `.env` ไม่มีผล)

## 3. Build Process
- เช็ค TypeScript ก่อน: `npx tsc --noEmit`
- Next.js 16 ไม่รัน ESLint ตอน `next build` แล้ว (lint แยกใช้ `npm run lint`)
- ก่อน push ให้แน่ใจว่า build ผ่าน (จำลองได้ด้วย `npm run build`)

## 4. บอท (GitHub Actions)
- Workflow ใช้ `schedule` (cron `0,30 * * * *`), `repository_dispatch` (`run-news`/`refresh-token`), `workflow_dispatch`
- `--scheduled-news` → บอทเช็คตารางเวลา (เวลาไทย) + dedup ต่อรอบ
- `--news` → บังคับโพสต์ทันที (ปุ่ม "Force Run News" บน dashboard)
- ⚠️ GitHub จะปิด cron ถ้า repo ไม่มี commit เกิน 60 วัน — ดูสถานะบอทบน dashboard

## 5. ข้อควรระวัง
- อย่าใช้ `runtime = 'edge'` โดยไม่จำเป็น (Prisma ไม่รองรับ edge)
- Secret เปลี่ยน (rotate) ตามคู่มือใน `README.md`
