# DATABASE DIAGRAM SKILLS — The Kop Bot

> แนวทาง visualize โครงสร้าง DB และการเปลี่ยน schema

---

## 1. Schema Visualization Requirement
- เมื่อเสนอการเปลี่ยน schema (เพิ่มตาราง/field/relation) ต้องแสดง **Database Diagram** ให้ผู้ใช้
- Format: **Mermaid.js** ER Diagram (`erDiagram`)

## 2. Mermaid ER Diagram Rules
- ระบุ relation ชัดเจน (1-1, 1-หลาย, หลาย-หลาย)
- ใส่ PK, FK และ core data types
- วาดเฉพาะตารางที่เกี่ยวข้อง ไม่ต้องวาดทั้ง DB

### ตัวอย่าง (The Kop Bot)
```mermaid
erDiagram
    User ||--o{ Post : "creates"
    User ||--o| PageSetting : "has"
    User ||--o{ RssSource : "owns"
    User ||--o{ AffiliateClick : "tracks"
    Post {
        string id PK
        string userId FK
        string title
        string content
        string status
        string fbPostId
    }
    PageSetting {
        string id PK
        string userId FK
        string pageAccessToken
        string newsSchedule
    }
```

## 3. Review Process
- ก่อนรัน migration หรือเขียน schema code ให้แสดง Mermaid diagram ก่อน
- รอผู้ใช้ approve ก่อนลงมือเขียนโค้ด schema จริง
