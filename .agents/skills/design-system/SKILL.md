# DESIGN SYSTEM SKILLS — The Kop Bot

> แนวทาง spacing, typography, และ component states

---

## 1. Spacing & Layout
- ใช้ Flexbox (`flex`) หรือ CSS Grid (`grid`) ในการจัด layout
- ใช้ gap สม่ำเสมอ: `gap-2` (8px), `gap-4` (16px), `gap-6`/`gap-8` (ส่วนใหญ่)
- การ์ด/panel ใช้ `p-4` หรือ `p-6` (หรือ inline style ตามของเดิม)

## 2. Typography
- Font หลัก: `'Inter'` (ประกาศใน `app/globals.css`)
- Headings: ใช้ fontWeight 700-800 (ดู `.page-header-title`, `.table-card-title`)
- Body: `text-sm` (13-14px) เป็นหลัก

## 3. Borders & Shadows
- มุมโค้ง: `rounded-xl`/`rounded-2xl` สำหรับการ์ด, `rounded-lg` สำหรับปุ่ม/input
- ใช้ shadow บางๆ (`0 1px 3px rgba(0,0,0,0.04)`) และ border `var(--border-main)`/`var(--border-light)`

## 4. Component States
ทุก element ที่ interactive ต้องมี states:
- **Hover:** เปลี่ยน background เล็กน้อย (ใช้ `var(--bg-hover)`)
- **Disabled:** `opacity-50` + `cursor-not-allowed`
- **Active:** `transform: scale(0.97)`

## 5. Responsive (Mobile-First)
- Build mobile-first
- ใช้ breakpoints `1024px / 768px / 480px` (ดู `globals.css`)
- Grid หลายคอลัมน์ต้องย่อเป็น 1 คอลัมน์บนมือถือ
