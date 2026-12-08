# AI / EXTERNAL SERVICE INTEGRATION — The Kop Bot

> แนวทางเชื่อมต่อกับบริการภายนอก (แปลภาษา, ประมวลผลภาพ, Facebook API, RSS)

---

## 1. การแปลภาษาไทย (google-translate-api-x)
- บอทใช้ `google-translate-api-x` (ฟรี) แปลชื่อข่าว + เนื้อหาเป็นไทย ใน `server/bot/run.mjs`
- **Post-process เสมอ:** หลังแปล ต้องผ่าน `applyGlossary()` + `cleanupText()` เพื่อแก้ชื่อนักเตะ/ทีม และลบข้อความขยะ
- Glossary อยู่ที่ `server/bot/glossary.mjs` — เพิ่มคำศัพท์ได้ที่ไฟล์นี้
- มี fallback: ถ้าแปลล้มเหลวให้ใช้ภาษาอังกฤษต้นฉบับ (อย่า crash)

## 2. ประมวลผลภาพ (sharp)
- ใช้ `sharp` สร้างรูป 1080×1080 (resize + gradient + ข้อความ + โลโก้) ใน `processImage()`
- ต้องมี `server/bot/assets/` (LOGO.png, Prompt-Bold.ttf)

## 3. Facebook Graph API (v20.0)
- โพสต์ผ่าน `https://graph.facebook.com/v20.0/...`
- ใช้ `axios` + `FormData` สำหรับอัปโหลดรูป
- Token ต้องถอดรหัสด้วย `decryptToken()` ก่อนใช้

## 4. ความน่าเชื่อถือ & Timeout
- ตั้ง timeout ให้ทุก external call (RSS/แปล/โหลดรูป ~10-12s)
- ถ้าบริการล้มเหลว ให้ log + fallback ที่สมเหตุสมผล อย่าให้บอท crash
- ใช้ `try...catch` รอบทุก external call
