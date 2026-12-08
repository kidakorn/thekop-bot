# UI & UX SKILLS — The Kop Bot

> กฎการออกแบบ UI ที่ AI agent ต้องปฏิบัติตาม

---

## 1. สี & Theme
- Theme อยู่ใน `app/globals.css` ใช้ Tailwind CSS v4 + daisyUI
- **สีหลัก:** `#C8102E` (แดง Liverpool), สีรอง `#EF233C`
- ใช้ CSS variables ที่ประกาศไว้: `--bg-main`, `--bg-card`, `--bg-hover`, `--text-main`, `--text-strong`, `--text-muted`, `--border-main` ฯลฯ
- **ห้าม** ใช้สี generic (`bg-blue-500` ฯลฯ) อย่างไม่จำเป็น — ใช้ตัวแปร theme หรือสีแดงหลัก

## 2. Component Design
- ใช้ `lucide-react` สำหรับไอคอน (อย่า import SVG แบบสุ่ม)
- Loading state: ปุ่มที่เรียก API ต้องมีสถานะ loading/disabled
- ห้ามใช้ placeholder image (via.placeholder.com) — ถ้าไม่มีรูปให้ render fallback

## 3. ข้อความภาษา
- UI หลักเป็น**ภาษาไทย** (มี label ภาษาอังกฤษปนบ้างตามของเดิม) — **ไม่มี** ระบบ translation key
- ข้อความที่แสดงผลข่าว (caption) ให้ใส่หัวโพสต์ + เนื้อหาที่อ่านจบในตัว (ดู `buildCaption()` ใน run.mjs)

## 4. Responsive
- รองรับทุกขนาด: ใช้ breakpoints `1024px / 768px / 480px` ใน `globals.css`
- ตรวจว่า layout ไม่ล้นบนมือถือ/แท็บเล็ต (grid ต้องย่อ 1 คอลัมน์, topbar ต้องไม่ overflow)
