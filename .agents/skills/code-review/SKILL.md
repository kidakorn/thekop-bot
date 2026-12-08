# CODE REVIEW SKILLS — The Kop Bot

> อ่านก่อน review หรือ refactor โค้ด

---

## 1. Review Principles
- **Functionality First:** โค้ดแก้ปัญหาโดยไม่พังของเดิมหรือไม่
- **Readability:** สะอาด ตั้งชื่อดี ดูแลง่าย
- **No Over-Engineering:** อย่า abstract ซับซ้อนเกินจำเป็น

## 2. Next.js App Router Specific
- `"use client"` ใช้เฉพาะเมื่อจำเป็น (hooks/event/browser API)
- ตรวจว่า SWR ใช้ถูก + `mutate()` เมื่อข้อมูลเปลี่ยน
- ตรวจว่าข้อความ UI ไม่ hardcode แบบไม่สม่ำเสมอ (UI เป็นไทยหลัก)

## 3. Bot Code (`server/bot/run.mjs`) Specific
- ไฟล์ `.mjs` ใช้ **tabs** indent (อย่าเปลี่ยนเป็น spaces ปนกัน)
- external call (RSS/แปล/FB/โหลดรูป) ต้องมี timeout + try/catch + fallback
- caption ต้องผ่าน `cleanupText()` + `applyGlossary()` (ภาษาไทย)

## 4. Performance & Clean Code
- ลบ import/ตัวแปรที่ไม่ได้ใช้
- ไฟล์ใหญ่เกิน 300 บรรทัด → พิจารณา split (แต่ `run.mjs` ใหญ่โดยธรรมชาติ — อย่าฝืน split ถ้าไม่คุ้ม)
- ไม่ทิ้ง `console.log()` ใน production code (ยกเว้น `console.error` สำหรับ error)

## 5. Security
- ตรวจว่าไม่มีการ hardcode secret, fallback key, หรือ token จริงในโค้ด
- ตรวจ API route เช็ค `auth()` ทุก endpoint ที่ protected
