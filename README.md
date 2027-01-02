# The Kop Bot ⚽

ระบบโพสต์ข่าวลิเวอร์พูลอัตโนมัติลง Facebook Page ของ **"คอบอลเดอะค็อป — The Kop"**
พร้อม Dashboard สำหรับตั้งค่า ตารางเวลา และระบบ Affiliate (Shopee)

## ✨ ฟีเจอร์หลัก

- 📰 **ดึงข่าวลิเวอร์พูลอัตโนมัติ** จาก RSS (BBC Sport, Liverpool Echo, This Is Anfield ฯลฯ)
- 🌐 **แปลเป็นภาษาไทย** อัตโนมัติ (Google Translate ฟรี)
- 🖼️ **สร้างรูป 1080×1080** พร้อมหัวข้อ + โลโก้ ก่อนโพสต์ (ใช้ `sharp`)
- ⏰ **โพสต์ตามตารางเวลาที่ตั้งไว้** (ผ่าน GitHub Actions ทุก 30 นาที)
- 🛍️ **แปะลิงก์ Affiliate (Shopee)** ในคอมเมนต์อัตโนมัติ + นับจำนวนคลิก
- 📊 **Dashboard** แสดงสถิติ ประวัติโพสต์ และสถานะบอท
- 🔐 **เข้ารหัส Facebook Token** ก่อนเก็บลงฐานข้อมูล (AES-256-GCM)

## 🧱 เทคโนโลยี

Next.js 16 (App Router) · React 19 · TypeScript · Prisma + PostgreSQL (Neon) ·
NextAuth v5 · Tailwind CSS v4 + daisyUI · SWR · sharp

---

## 🚀 เริ่มต้นใช้งาน (รันบนเครื่อง)

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. ตั้งค่า environment
cp .env.example .env
# แล้วกรอกค่าจริงลงใน .env

# 3. push schema ลงฐานข้อมูล (ถ้ายังไม่มี)
npx prisma db push

# 4. ตั้งค่าบัญชีเจ้าของตามหัวข้อด้านล่างก่อนรัน dev server
npm run dev
```

เปิด `http://localhost:3000` → ล็อกอิน → ไปที่ **Settings** ใส่ Facebook Page ID + Access Token

---

## บัญชีเจ้าของเพจ

1. ใช้ฐานข้อมูลเดิมและเก็บ `NEXTAUTH_SECRET` ค่าเดิมเพื่อให้บอตอ่าน Facebook Token ได้
2. ตั้ง `ADMIN_USERNAME` และ `ADMIN_PASSWORD` ใน .env และ Vercel ใช้รหัสผ่านยาวที่ไม่ซ้ำกับบริการอื่น ห้ามใส่คำนำหน้า NEXT_PUBLIC_ หรือ commit .env
3. หากมีผู้ใช้ในฐานข้อมูลเพียงคนเดียว เว็บและบอตจะเลือกบัญชีนั้นโดยอัตโนมัติ หากมีหลายคนให้กำหนด `ADMIN_USER_ID` ให้ตรงกันใน .env, Vercel และ GitHub Actions Secrets ไม่ต้องส่งรหัสผ่านให้ GitHub Actions
4. รีสตาร์ตเว็บหรือ deploy ใหม่เมื่อเปลี่ยนข้อมูลเข้าสู่ระบบ เซสชันที่ใช้ค่าเก่าจะถูกปฏิเสธ หากกรอกรหัสผ่านผิดครบ 5 ครั้งในรอบ 10 นาที ให้รอรอบใหม่
5. หากรหัสผ่านใน .env มีเครื่องหมายดอลลาร์ ให้เขียนเป็น `\$` เพื่อป้องกัน Next.js ขยายค่าตัวแปร ใน Vercel ใส่ค่าจริง

## 🤖 ระบบ Auto-post ทำงานยังไง

```
Vercel Schedules (ทุก 30 นาที, เชื่อถือได้)
   → เคาะ /api/cron (มี CRON_SECRET กันคนเรียกมั่ว)
   → trigger GitHub Action ผ่าน repository_dispatch
   → รัน server/bot/run.mjs --scheduled-news
   → เช็คตารางเวลาใน Settings (เวลาไทย)
   → ถ้าถึงเวลา + ยังไม่เคยโพสต์รอบนี้ → โพสต์ลง Facebook
```

- ตารางเวลาตั้งได้ที่ **Settings → News Schedule** (ค่าเริ่มต้น 08:00 / 12:00 / 16:00 / 20:00) — บอทจะโพสต์**เฉพาะเวลาที่ตั้งไว้**เท่านั้น
- ปุ่ม **"Force Run News"** บน Dashboard = สั่งโพสต์ทันที (manual)
- หน้า Dashboard มี **"สถานะบอท"** บอกว่ารันล่าสุดเมื่อไหร่ / สำเร็จหรือไม่

> 💡 **ทำไมใช้ Vercel Schedules?** GitHub Actions `schedule` (cron) เชื่อถือไม่ได้ (ยิงได้แค่วันละ 2-3 ครั้งแบบสุ่ม) เลยเปลี่ยนมาใช้ Vercel Schedules ยิงทุก 30 นาที แล้ว trigger GitHub Action ผ่าน `repository_dispatch` ซึ่งรัน 100% ทุกครั้ง (กลไกเดียวกับปุ่ม Force Run)

---

## ☁️ Deploy บน Vercel

1. Push โค้ดขึ้น GitHub แล้ว import repo ใน Vercel
2. ตั้งค่า **Environment Variables** ใน Vercel (ตาม `.env.example`)
   - จำเป็น: `DATABASE_URL`, `NEXTAUTH_SECRET`, `GITHUB_PAT`
   - **`CRON_SECRET`** — สร้าง random string (≥16 ตัว) เช่น `openssl rand -hex 16` ใช้กันไม่ให้คนอื่นมาเรียก `/api/cron`
   - `NEXTAUTH_URL` ตั้งเป็น `https://<โปรเจ็ค>.vercel.app` (หรือลบออกให้ Vercel auto-detect)
3. Deploy

> ตัวบอทจริงรันบน GitHub Actions (ไม่ใช่ Vercel) ดังนั้นต้องตั้ง `DATABASE_URL` กับ `NEXTAUTH_SECRET` ใน **GitHub Secrets** ด้วย (Settings → Secrets and variables → Actions)
>
> หลัง deploy แล้ว เข้า Vercel Dashboard → **Schedules** → ตรวจว่า schedule `bot-news` ขึ้นสถานะ **Active**

---

## 🔐 การ Rotate กุญแจลับ (ทำเมื่อกุญแจรั่วไหล)

ถ้าสงสัยว่า token รั่วไหล ให้เปลี่ยนใหม่ทั้งหมดตามนี้:

1. **Facebook Page Access Token**
   - เข้า [developers.facebook.com](https://developers.facebook.com) → App ของคุณ → Graph API Explorer → สร้าง token ใหม่ (สิทธิ์ `pages_manage_posts`, `pages_read_engagement`)
   - นำ token ใหม่ไปวางใน **Settings → Facebook Page Integration**

2. **GitHub PAT (`GITHUB_PAT`)**
   - GitHub → Settings → Developer settings → Personal access tokens → revoke ตัวเก่า → สร้างใหม่ (สิทธิ์แค่ `repo`)
   - ไปวางใน Vercel Env และ `.env`

3. **NEXTAUTH_SECRET**
   - สร้าง random string ใหม่ เช่น `openssl rand -base64 32`
   - ไปวางใน Vercel Env + GitHub Secrets + `.env` **(ทุกที่ต้องตรงกัน)**

5. **รหัสผ่านฐานข้อมูล (Neon)**
   - เข้า [console.neon.tech](https://console.neon.tech) → Project → Settings → Reset password → แก้ `DATABASE_URL` ใหม่ทุกที่

> ⚠️ **ห้าม commit ไฟล์ `.env`** ขึ้น GitHub เด็ดขาด (`.gitignore` กันไว้แล้ว) — ใช้ `.env.example` เป็นแม่แบบแทน

---

## 📁 โครงสร้างโปรเจ็ค

```
app/                  # หน้าเว็บ + API routes (Next.js App Router)
  api/                #   posts, stats, settings, affiliate, bot-status, run-news, cron, auth
components/           # UI components (dashboard, settings, feeds, layout, ...)
hooks/                # usePosts, useSettings (SWR hooks)
lib/                  # auth, db (Prisma), crypto (เข้ารหัส token)
server/bot/run.mjs    # ตัวบอทหลัก (รันโดย GitHub Actions)
prisma/schema.prisma  # โมเดลข้อมูล (User, Post, PageSetting, RssSource, ...)
vercel.json           # Vercel Schedules (นาฬิกาปลุกบอททุก 30 นาที)
.github/workflows/    # GitHub Actions trigger
```

## 🧩 การตั้งค่าอื่นๆ

- **RSS Feeds** — แก้ที่ Settings → แหล่งที่มาของข่าว
- **โพสต์แบบรูป/ลิงก์** — สลับได้ที่ Settings → Bot Behaviour
- **ปิดการแปลไทย** — Settings → แปลข่าวเป็นภาษาไทย (ปิดแล้วจะโพสต์ภาษาอังกฤษต้นฉบับ)

## ตรวจสอบโพสต์ข่าวแบบออฟไลน์

- `npm run test:bot` ทดสอบตัวกรองข่าว การแปล รูปภาพ และการส่งโพสต์ด้วยข้อมูลจำลอง
- `npm run bot:dry-run` แสดงตัวอย่างข่าวสมมติ 5 เรื่องใน 4 สถานการณ์ ไม่เชื่อมต่อฐานข้อมูลหรือ Facebook
- เปิดอัปโหลดรูปเมื่อมีสิทธิ์เผยแพร่ภาพจากแหล่งข่าวที่ตั้งไว้ บอตตรวจไฟล์ภาพได้แต่ไม่สามารถตรวจสิทธิ์การเผยแพร่แทนผู้ดูแลได้
- เมื่อเปิดอัปโหลดรูป บอตใช้ภาพจากข่าวที่มีข้อมูลยืนยันว่าตรงกับเนื้อหา หรือสร้างการ์ดแดงพร้อมพาดหัวเมื่อไม่มีภาพที่เหมาะสม เมื่อปิดอัปโหลดรูป บอตจะโพสต์ข้อความล้วน ทุกแบบใส่ลิงก์ต้นฉบับในคอมเมนต์แรก
- ภาพข่าวครอปกึ่งกลาง 1080 × 1080 พร้อมเฟดดำและโลโก้มุมขวาล่าง ปิด “แสดงหมวดข่าวบนรูป” เพื่อซ่อนเฉพาะป้ายมุมซ้ายล่าง
