# BACKEND SKILLS — The Kop Bot

> กฎสำหรับ Backend ของ The Kop Bot (Next.js App Router API Routes + บอทโพสต์ข่าว) อ่านก่อนแก้โค้ด backend ทุกครั้ง

---

## 1. โครงสร้าง API Routes
- Endpoints ทั้งหมดอยู่ที่ `app/api/` (ไม่มี `src/`)
- ใช้ App Router syntax: `export async function GET()`, `POST(request: Request)` ฯลฯ
- คืนค่า JSON ด้วย `NextResponse.json({ ... }, { status: ... })`
- Route ที่มีอยู่: `posts`, `posts/[id]`, `stats`, `settings`, `affiliate`, `affiliate/stats`, `bot-status`, `run-news`, `register`, `auth/[...nextauth]`

## 2. Authentication & Authorization
- ทุก endpoint ที่ protected ต้องเช็ค session ผ่าน NextAuth v5 (`auth()` จาก `@/lib/auth`):
```ts
import { auth } from '@/lib/auth'
const session = await auth()
if (!session?.user?.id) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
const userId = session.user.id
```
- ข้อมูลทุกอย่างผูกกับ `userId` (multi-tenant: 1 user = 1 Facebook Page)

## 3. การเข้าถึงฐานข้อมูล
- ใช้ Prisma client ตัวเดียวจาก `@/lib/db` (`import prisma from '@/lib/db'`) — อย่าสร้าง client ใหม่
- PostgreSQL (Neon) ผ่าน `@prisma/adapter-pg`

## 4. Input Validation
- ตรวจ body/query ก่อนใช้เสมอ อย่าเชื่อ client input
- ตัวอย่าง: `/api/settings` ตรวจว่า `news_schedule` / `rss_feeds` เป็น array ก่อน

## 5. Error Handling
- ห้าม expose database error หรือ API key ใน response
- ใช้ `try...catch` ครอบ logic หลัก
- `console.error` ฝั่ง server แล้วคืนข้อความสะอาด เช่น `{ error: 'Failed to fetch posts' }`

## 6. บอท (ไม่ใช่ API Route)
- ตัวบอทอยู่ที่ `server/bot/run.mjs` (standalone Node `.mjs` ใช้ tabs, ไม่มี TypeScript)
- รันบน GitHub Actions (`.github/workflows/bot.yml`) ไม่ใช่บน Vercel
- Facebook Token ถูกเข้ารหัส AES-256-GCM ก่อนเก็บลง DB และถอดรหัสด้วย `decryptToken()` ก่อนโพสต์
- การแปลข่าวใช้ `google-translate-api-x` + post-process ผ่าน glossary (`server/bot/glossary.mjs`)
