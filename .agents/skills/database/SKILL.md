# DATABASE SKILLS (PostgreSQL + Prisma) — The Kop Bot

> แนวทางจัดการฐานข้อมูล PostgreSQL (Neon) ผ่าน Prisma

---

## 1. Schema & Migrations
- **Schema Source:** `prisma/schema.prisma` เป็นไฟล์เดียวที่ใช้
- Models: `User`, `Account`, `Session`, `VerificationToken`, `Post`, `PageSetting`, `RssSource`, `AffiliateClick`, `Setting`
- **Migrations:** ห้ามรัน migration (`migrate dev` / `db push`) อัตโนมัติโดยไม่ถามผู้ใช้ก่อน (กันข้อมูลหาย)
- Naming: ใช้ `camelCase` สำหรับ field, table เป็น plural (`users`, `posts`, `page_settings`)

## 2. การเข้าถึง DB ในแอพ
- ใช้ Prisma client ตัวเดียวจาก `lib/db.ts` (`import prisma from '@/lib/db'`)
- `lib/db.ts` ใช้ `@prisma/adapter-pg` + `pg` Pool (connection pooling สำหรับ serverless)
- บอท (`server/bot/run.mjs`) สร้าง Prisma client เอง (แยกจากแอพ เพราะรันเป็น Node process บน GitHub Actions)

## 3. Query Performance
- หลีกเลี่ยง N+1: อย่า query ใน loop ถ้าจำเป็น (บางจุดเดิมมี แต่พยายามอย่าเพิ่ม)
- `Post`, `RssSource`, `AffiliateClick` ผูกกับ `userId` — ถ้าเพิ่มการค้นหา/กรอง ให้พิจารณา index (`@@index`)

## 4. Data Integrity & Transactions
- เมื่อแก้หลายตารางพร้อมกัน (เช่น `/api/settings` ลบ + สร้าง `RssSource` ใหม่) ใช้ `prisma.$transaction`
- `Setting` เป็น key-value table (`key`, `value`) — ใช้เก็บค่าระบบ เช่น `last_bot_run` (สถานะรันบอท)

## 5. ข้อควรรู้
- `Post.status` เป็น enum: `PENDING | POSTED | FAILED | SKIPPED`
- `PageSetting` เก็บ `pageAccessToken` แบบ**เข้ารหัส** (AES-256-GCM) — ห้ามเก็บ plaintext
- `AffiliateClick` ใช้ track การคลิก affiliate link
