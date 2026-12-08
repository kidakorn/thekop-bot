# TESTING SKILLS — The Kop Bot

> แนวทางเขียน/ดูแล test

---

## 1. Testing Philosophy & Scope
- **Critical Paths First:** บอท (`server/bot/run.mjs`) + API auth + การ save settings
- Unit tests (`*.test.ts`): test ฟังก์ชันเดี่ยว (เช่น `getNewsCategory()`, `cleanupText()`, `applyGlossary()`, `buildCaption()`)
- Component tests (`*.test.tsx`): ใช้ React Testing Library — test การ render ข้อความ + trigger `onClick`

## 2. Naming & Organization
- วาง test ใกล้ไฟล์ที่ test (เช่น `Button.tsx` → `Button.test.tsx`) หรือใน `__tests__/`
- Pattern: `it('should [expected] when [condition]')`

## 3. Mocking & External Services
- **ห้าม** เรียกของจริงตอน test: mock `google-translate-api-x`, Facebook Graph API, RSS fetch, และ Prisma
- ใช้ `jest.mock` หรือ MSW

## 4. End-to-End (E2E)
- ถ้าใช้ Playwright/Cypress ให้ test journey หลัก: Login → ตั้งค่า Settings → ดู Dashboard/Post History
- ใช้ `data-testid` บน element สำคัญ แทน CSS selector ที่เปราะ

## 5. ข้อควรรู้
- `server/bot/run.mjs` เป็น `.mjs` (ESM, tabs, ไม่มี TS) — test ฟังก์ชันแยกต้อง refactor ออกมาเป็น module ก่อน หรือ test ผ่าน integration
