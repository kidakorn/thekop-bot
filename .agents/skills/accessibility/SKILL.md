# ACCESSIBILITY (A11y) SKILLS — The Kop Bot

> แนวทางให้แอพใช้งานได้ทุกคน รวมถึงผู้ใช้ assistive tech

---

## 1. Semantic HTML
- ใช้ HTML5 tags ถูกต้อง: `<main>`, `<nav>`, `<aside>`, `<section>`, `<button>` (Sidebar ใช้ `<aside>`/`<nav>` อยู่แล้ว)
- Headings เรียงลำดับถูกต้อง ไม่ข้ามระดับ

## 2. Interactive Elements
- ใช้ `<button>` สำหรับ action, ใช้ `<a>`/`<Link>` สำหรับ navigation
- **Icon-only button** ต้องมี `aria-label` หรือ `title` (เช่นปุ่ม hamburger, ปุ่ม Force Run บนมือถือ)
- อย่าลบ `outline` โดยไม่มี focus state ทดแทน

## 3. Visual Accessibility
- `<img>` ต้องมี `alt` (decorative ใช้ `alt=""`)
- Contrast: ข้อความต้องอ่านชัดบนพื้นหลัง (dark mode ด้วย)

## 4. ข้อควรรู้ (ของเดิม)
- โค้ดเดิมมี `<a onClick>` แทน `<button>` ใน Sidebar nav — ถ้าแก้ให้ใช้ semantic ที่ถูกต้อง
- Modal (components/ui/Modal.tsx) ควรมี focus management และปิดด้วย Esc/คลิกพื้นหลัง (มี click-outside อยู่แล้ว)
