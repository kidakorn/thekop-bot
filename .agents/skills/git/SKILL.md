# GIT CONVENTIONS — The Kop Bot

> อ่านก่อนเขียน commit message หรือ push

## 1. Commit Message Format
ใช้ Conventional Commits: `<type>: <description>`

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`

ตัวอย่าง:
- `feat: add category header + Thai glossary to bot captions`
- `fix: align auto-post cron to 30-min slots`

## 2. Language
- Commit message เป็นภาษาอังกฤษ สั้นแต่ชัดเจน
- กรณีแก้หลายเรื่อง ให้สรุปใน body (ใช้ `-m` หลายบรรทัด)

## 3. .gitignore Rules & Tracking
- **ห้าม commit secret:** `.env`, `.env.local`, credential ใดๆ ต้องอยู่ใน `.gitignore` เสมอ
- อย่า commit `node_modules/`, `.next/`, build artifacts (เช่น `tsconfig.tsbuildinfo`)
- `.agents/` **ควร** commit ขึ้น repo (เพื่อให้ทุก agent/developer เห็น context เดียวกัน) — อย่าใส่ใน `.gitignore`

## 4. การ push
- branch หลัก: `main` → remote `origin` (https://github.com/kidakorn/thekop-bot.git)
- push แล้ว Vercel จะ auto-deploy
