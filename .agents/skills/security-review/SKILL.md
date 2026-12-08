# SECURITY & SECRETS SKILLS — The Kop Bot

> กฎ CRITICAL เรื่องความปลอดภัย, secret, และ environment variables

---

## 1. ห้ามแตะไฟล์ secret
- **ห้าม** อ่าน/แก้/แสดงเนื้อหาของ `.env`, `.env.local`, `.env.production` หรือไฟล์ที่มี API key
- ถ้าต้องแก้ env ให้บอกผู้ใช้ทำเอง อย่า echo/cat ค่า secret ลงไฟล์
- ใช้ `.env.example` เป็นแม่แบบ (ไม่มี secret จริง) — **ห้าม** commit `.env` (อยู่ใน `.gitignore` แล้ว)

## 2. Facebook Token Security
- Page Access Token ถูกเข้ารหัส **AES-256-GCM** ก่อนเก็บลง DB (`lib/crypto.ts` ใช้ `encryptToken()`)
- คีย์ได้จาก `NEXTAUTH_SECRET` (scrypt) — **ห้าม** ใช้ fallback key แบบ hardcode
- `/api/settings` จะคืน token แบบ masked (`EAAC********`) ไม่งั้นไม่คืนค่าจริง

## 3. API Security
- ทุก API route ที่ sensitive ต้องเช็ค NextAuth session ก่อน (`const session = await auth()`)
- ห้ามคืน field ที่ไม่จำเป็น (เช่น token, password) ไปให้ client
- `/api/register` ถูกปิดโดย default (ต้องตั้ง `ALLOW_REGISTRATION=true`)

## 4. Input Validation
- Validate + sanitize input ก่อนส่งต่อ DB หรือ Facebook API
- อย่าเชื่อค่า cost/สิทธิ์จากฝั่ง client

## 5. Secrets ที่ต้องตั้ง (สำหรับผู้ใช้)
- `DATABASE_URL`, `NEXTAUTH_SECRET` → ตั้งทั้งใน Vercel Env + GitHub Actions Secrets (บอทใช้)
- `GITHUB_PAT`, `GOOGLE_CLIENT_ID/SECRET` → ตั้งตามการใช้งาน
- ดูคู่มือ rotate secret ใน `README.md`
