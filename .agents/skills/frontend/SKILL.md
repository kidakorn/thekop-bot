# FRONTEND SKILLS — The Kop Bot

> กฎ/แนวทางสำหรับ FRONTEND (Next.js client/server components, UI, state) ของ The Kop Bot อ่านก่อนแก้โค้ด frontend

---

## 1. Tech Stack (Frontend)
- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + daisyUI (theme หลักที่ `app/globals.css` ใช้ CSS variables)
- **Data Fetching:** SWR (`useSWR`) — ดู `hooks/usePosts.ts`, `hooks/useSettings.ts`
- **Icons:** `lucide-react`
- **Animation/Chart:** `framer-motion`, `recharts`

## 2. Next.js App Router Rules
- Pages อยู่ที่ `app/` (ไม่มี `src/`): `app/page.tsx` (dashboard), `app/login/page.tsx`
- ใส่ `"use client"` เฉพาะเมื่อใช้ hooks (`useState`/`useEffect`), event handlers, หรือ browser API
- **ภาษา UI:** หลักเป็นภาษาไทย (มี label ภาษาอังกฤษปนบ้างตามที่มีอยู่) — **ไม่มี** ระบบ i18n/useLanguage ให้ทำตามของเดิม

## 3. โครงสร้าง Dashboard
- `app/page.tsx` เป็น dashboard หลัก มี tabs: `dashboard` | `feeds` | `analytics` | `settings` | `affiliate`
- ใช้ `useState` สำหรับ active tab (ไม่ใช่ URL params)
- Layout: `components/layout/Sidebar.tsx` (fixed), `components/layout/Topbar.tsx` (sticky), `main-content` (margin-left ตาม sidebar)

## 4. Styling & Theme
- ใช้ CSS variables ที่ประกาศใน `app/globals.css` (`:root` และ `.dark`):
  - `--bg-main`, `--bg-card`, `--bg-hover`
  - `--text-main`, `--text-strong`, `--text-muted`, `--text-muted-light`
  - `--border-main`, `--border-light`
- สีหลัก: `#C8102E` (แดง Liverpool), สีรอง `#EF233C`
- โค้ดเดิมใช้ **inline style + CSS class** ผสมกัน — เมื่อเพิ่มของใหม่ ให้สอดคล้องกับส่วนรอบๆ
- มี CSS แยก: `app/styles/cards.css`, `table.css`, `sidebar.css`

## 5. Responsive
- ใช้ breakpoints CSS ใน `globals.css`: `max-width: 1024px`, `768px`, `480px`
- Grid ที่ใช้บ่อย: `.stats-grid` (การ์ดสถิติ), `.split-grid` (คอลัมน์หลัก + ข้าง)
- `isMobile` (JS, `window.innerWidth < 769`) ใช้ซ่อน/แสดงของใน Topbar/Sidebar

## 6. Data Fetching & SWR
- ใช้ SWR + `refreshInterval` สำหรับข้อมูล realtime (posts/stats refresh 30s)
- หลังแก้ข้อมูล ให้ `mutate()` เพื่อรีเฟรช

## 7. Error Handling & Toast
- Wrap API call ใน `try...catch`
- แจ้งผู้ใช้ด้วย `Toast` (components/ui/Toast.tsx) ผ่าน `showToast(msg, 'success' | 'error')`
