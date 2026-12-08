---
metadata:
  version: 2.0.0
  description: "Central Registry and Instructions for The Kop Bot Skills"
  author: "The Kop Bot Architecture"
  last_updated: "2026-12-09"
---

# 🎯 Master Skills Requirement & Registry

ไฟล์นี้เป็นศูนย์กลาง (`requirement.md`) กำหนด metadata, instructions และ trigger การใช้งานของทุก AI Skill ใน `.agents/skills/`

> **Instruction for AI Agents:**
> เมื่อได้งานใหม่ ให้ดู registry นี้ก่อน เพื่อรู้ว่าต้องโหลด `SKILL.md` ไฟล์ไหนเข้า context ก่อนแก้โค้ด

## 📦 Skills Inventory & Metadata

### 1. Frontend Core (`/frontend/SKILL.md`)
- **Triggers:** แก้ `page.tsx`, `layout.tsx`, components, state
- **Instruction:** Next.js 16 App Router, `"use client"` เฉพาะที่จำเป็น, SWR, theme CSS variables, responsive

### 2. Backend & API (`/backend/SKILL.md`)
- **Triggers:** แก้ `app/api/`, NextAuth session
- **Instruction:** เช็ค `auth()` ทุก endpoint, Prisma client เดียว, error handling สะอาด, โครงสร้างบอท

### 3. Database (`/database/SKILL.md`)
- **Triggers:** แก้ `prisma/schema.prisma`, query, migration
- **Instruction:** ห้ามรัน migration อัตโนมัติ, ใช้ Prisma client เดียว, transaction, token เข้ารหัส

### 4. UI & UX (`/ui-ux/SKILL.md`)
- **Triggers:** Tailwind, ปุ่ม, layout ภาพ
- **Instruction:** สีแดงหลัก #C8102E, `lucide-react`, loading state, responsive ทุกขนาด

### 5. Design System (`/design-system/SKILL.md`)
- **Triggers:** สร้าง reusable component, จัด spacing/typography
- **Instruction:** Flexbox/Grid, font Inter, border/shadow บาง, component states ครบ

### 6. Security Review (`/security-review/SKILL.md`)
- **Triggers:** API key, `.env`, sanitization, auth
- **Instruction:** ห้ามแตะ `.env`, token เข้ารหัส AES-256-GCM, masked token ใน API

### 7. Performance & SEO (`/performance-seo/SKILL.md`)
- **Triggers:** เพิ่มรูป, optimize, metadata
- **Instruction:** bundle size, SWR refreshInterval พอดี, metadata ใน layout

### 8. Testing (`/testing/SKILL.md`)
- **Triggers:** เขียน unit/e2e test
- **Instruction:** test ฟังก์ชันบอท + API auth ก่อน, mock external API, data-testid

### 9. Code Review (`/code-review/SKILL.md`)
- **Triggers:** refactor, review, split ไฟล์
- **Instruction:** readability, unused import, security, run.mjs ใช้ tabs

### 10. Git Conventions (`/git/SKILL.md`)
- **Triggers:** commit, push
- **Instruction:** Conventional Commits, ห้าม commit `.env`, `.agents/` ควร commit

### 11. AI / External Integration (`/ai-integration/SKILL.md`)
- **Triggers:** เชื่อมต่อแปลภาษา/รูป/Facebook API/RSS
- **Instruction:** timeout + fallback, glossary post-process, sharp, Graph API v20.0

### 12. Accessibility / A11y (`/accessibility/SKILL.md`)
- **Triggers:** สร้าง component, modal, input
- **Instruction:** semantic HTML, ARIA, focus, contrast

### 13. Deployment & CI/CD (`/deployment/SKILL.md`)
- **Triggers:** next.config, env, build script
- **Instruction:** Vercel (แอพ) + GitHub Actions (บอท), secret 2 ที่, tsc ก่อน build

### 14. DB Diagram (`/db-diagram/SKILL.md`)
- **Triggers:** ออกแบบ/เปลี่ยน schema
- **Instruction:** Mermaid ER diagram + รออนุมัติก่อนเขียน schema

---

## 🛠️ How to Apply Multiple Skills
ถ้างานคร่อมหลาย domain ให้โหลด skill ที่เกี่ยวข้องทั้งหมด เช่น "เพิ่ม API endpoint ใหม่ + ต่อ UI":
- `backend/SKILL.md` (API)
- `frontend/SKILL.md` + `ui-ux/SKILL.md` (UI)
- `security-review/SKILL.md` (ถ้าเกี่ยวกับ secret/auth)
- `db-diagram/SKILL.md` (ถ้าเปลี่ยน schema)
