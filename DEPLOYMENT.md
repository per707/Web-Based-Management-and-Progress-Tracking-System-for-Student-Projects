# คู่มือการเตรียมความพร้อมและการติดตั้งระบบสู่สภาพแวดล้อมจริง (DEPLOYMENT & PRODUCTION GUIDE)
## ระบบบริหารจัดการวิชาโครงการ (Student Project Management System)

> **เวอร์ชันเอกสาร:** 1.0.0  
> **ปรับปรุงล่าสุด:** วันที่ 12 พฤศจิกายน 2569  
> **เอกสารอ้างอิงหลัก:** [Rule.main.md](file:///c:/Users/Intanon/test3/Rule.main.md)

---

## สารบัญ (Table of Contents)
1. [ความเข้าใจเกี่ยวกับระบบแสดงตัวอย่างเอกสาร (Document Preview & Viewers)](#1-ความเข้าใจเกี่ยวกับระบบแสดงตัวอย่างเอกสาร)
2. [การจัดการที่จัดเก็บไฟล์อัปโหลด (File Storage Strategy)](#2-การจัดการที่จัดเก็บไฟล์อัปโหลด)
3. [การปรับขนาดไฟล์สูงสุดบนเว็บเซิร์ฟเวอร์ (Nginx / Reverse Proxy Config)](#3-การปรับขนาดไฟล์สูงสุดบนเว็บเซิร์ฟเวอร์)
4. [การเปลี่ยนผ่านฐานข้อมูลจาก SQLite สู่ PostgreSQL (Database Migration)](#4-การเปลี่ยนผ่านฐานข้อมูล)
5. [ตัวแปรสภาพแวดล้อมที่จำเป็น (Environment Variables: .env)](#5-ตัวแปรสภาพแวดล้อมที่จำเป็น)
6. [แนวทางการติดตั้งบนเซิร์ฟเวอร์จริง (VPS / On-Premise Ubuntu / Docker)](#6-แนวทางการติดตั้งบนเซิร์ฟเวอร์จริง)
7. [การรักษาความปลอดภัยและข้อกำหนด PDPA (Security & Data Privacy)](#7-การรักษาความปลอดภัยและข้อกำหนด-pdpa)
8. [รายการตรวจสอบก่อนเปิดใช้งานจริง (Pre-Flight Checklist)](#8-รายการตรวจสอบก่อนเปิดใช้งานจริง)

---

## 1. ความเข้าใจเกี่ยวกับระบบแสดงตัวอย่างเอกสาร (Document Preview & Viewers)

### 1.1 ภาพตัวอย่างของ Google Drive / Google Docs Viewer (ตามที่ผู้ใช้สอบถาม)
ภาพที่ปรากฏใน Google Drive (มีแถบหน้ากระดาษย่อด้านซ้าย, เครื่องมือซูม, ค้นหา, และปุ่มพิมพ์) คือ **Google Document Viewer Engine**

```mermaid
flowchart LR
    subgraph Localhost_Environment["1. สภาพแวดล้อม Localhost (เครื่องพัฒนา)"]
        UserPC["เครื่องส่วนตัว (Localhost:3000)"]
        GoogleServer1["Google / Microsoft Cloud"]
        UserPC -- "ส่ง URL: http://localhost:3000/..." --> GoogleServer1
        GoogleServer1 -- "❌ ดึงไฟล์ไม่ได้ (Blocked/Unreachable)" --> UserPC
    end

    subgraph Production_Environment["2. สภาพแวดล้อม Production (โดเมนจริง)"]
        CollegeServer["เซิร์ฟเวอร์วิทยาลัย (https://project.college.ac.th)"]
        GoogleServer2["Google / Microsoft Cloud"]
        UserBrowser["ผู้ใช้งาน (อาจารย์/นักศึกษา)"]
        
        UserBrowser -- "กด [ดูตัวอย่าง]" --> CollegeServer
        GoogleServer2 -- "ดึงไฟล์ผ่าน HTTPS สาธารณะ" --> CollegeServer
        GoogleServer2 -- "ส่งหน้าตา Viewer (แบบในรูป) กลับมาแสดง" --> UserBrowser
    end
```

### 1.2 เหตุผลทางเทคนิค: ทำไมรันบน `localhost` แล้วใช้ Viewer ออนไลน์ไม่ได้?
1. **Google Docs Viewer** (`https://docs.google.com/viewer?url={FILE_URL}&embedded=true`) หรือ **Office Online Viewer** (`https://view.officeapps.live.com/op/view.aspx?src={FILE_URL}`) คือ **บริการภายนอก (Third-Party Cloud Services)**
2. เซิร์ฟเวอร์ของ Google หรือ Microsoft จะต้อง **วิ่งมาดาวน์โหลดไฟล์จาก URL ที่เราระบุไปเรนเดอร์บนเซิร์ฟเวอร์ของเขาก่อน** แล้วจึงส่งโครงร่างหน้าตามาแสดงในหน้าเว็บของเรา
3. เมื่อเราทดสอบในเครื่อง (`localhost:3000` หรือ IP ภายในเช่น `192.168.1.50`) เซิร์ฟเวอร์ของ Google ที่อยู่บนอินเทอร์เน็ตสาธารณะ **ไม่สามารถเข้าถึงคอมพิวเตอร์ของเราได้** จึงเกิดข้อผิดพลาด `No Preview Available` หรือ `File not found`
4. **เมื่อติดตั้งบนเซิร์ฟเวอร์จริง (Production):** ที่มี Public IP หรือโดเมนที่มี HTTPS (เช่น `https://project.technic.ac.th`) บริการ Viewer เหล่านี้จะสามารถเข้าถึงไฟล์และเปิดอ่านเอกสาร Word/PDF ได้เหมือนในภาพทันที

### 1.3 ความแตกต่างระหว่างการแสดงผล PDF และ DOCX
* **ไฟล์ PDF (`.pdf`):**
  * **ทำงานได้ทุกที่ 100% แม้อยู่บน `localhost`** เพราะเบราว์เซอร์สมัยใหม่ (Chrome, Edge, Safari, Firefox) มี PDF Viewer คุณภาพสูงฝังอยู่ในตัวเบราว์เซอร์อยู่แล้ว ไม่ต้องส่งไฟล์ไปให้ Google หรือ Microsoft ช่วยเรนเดอร์
  * เลขหน้า, ฟอนต์ภาษาไทย, ตาราง และรูปลายเซ็น **ไม่เพี้ยนแน่นอน 100%**
* **ไฟล์ Word (`.docx`):**
  * เว็บบราวเซอร์ไม่มีตัวอ่าน `.docx` ในตัว จึงต้องพึ่งพาบริการภายนอก หรือต้องดาวน์โหลดมาเปิดใน Microsoft Word บนเครื่อง
  * **คำแนะนำสำหรับโครงงาน:** ควรกำหนดให้การส่งตรวจเล่มจริง บทที่ 1–5 และ ทค.2 บันทึกเป็น **PDF (.pdf)** เป็นเกณฑ์หลัก เพื่อป้องกันปัญหาฟอนต์เลื่อน หน้ากระดาษตกหล่น และเปิดดูผ่านเว็บได้ทันที

---

## 2. การจัดการที่จัดเก็บไฟล์อัปโหลด (File Storage Strategy)

ปัจจุบันระบบจัดเก็บไฟล์ไว้ที่ไดเรกทอรี `public/uploads/` ภายในโปรเจกต์ (Single Submission Box Overwrite)

### 2.1 บนเซิร์ฟเวอร์จริง (Linux / Ubuntu VPS)
* **สิทธิ์ของโฟลเดอร์ (Folder Permissions):**
  ต้องตรวจสอบให้กระบวนการของ Node.js (เช่น PM2 หรือ Docker) มีสิทธิ์เขียนไฟล์ลงโฟลเดอร์:
  ```bash
  sudo chown -R www-data:www-data /var/www/student-project/public/uploads
  sudo chmod -R 775 /var/www/student-project/public/uploads
  ```
* **การสำรองข้อมูล (Backup Routine):**
  ควรตั้ง Cron job ใน Linux สำรองข้อมูลโฟลเดอร์ `public/uploads` ควบคู่กับฐานข้อมูลทุกวัน:
  ```bash
  # ตัวอย่างสคริปต์สำรองข้อมูลทุกเที่ยงคืน
  tar -czf /backup/uploads_$(date +\%F).tar.gz /var/www/student-project/public/uploads
  ```

### 2.2 การเปลี่ยนไปใช้ Object Storage (เมื่อระบบมีขนาดใหญ่ขึ้น)
หากสถาบันต้องการขยายระบบรองรับทั้งมหาวิทยาลัย สามารถปรับโค้ดใน `src/actions/submissionActions.ts` ให้บันทึกไฟล์ไปยัง S3-Compatible Storage เช่น:
* **MinIO (On-Premise):** ติดตั้งบนเซิร์ฟเวอร์ของวิทยาลัยเอง ปลอดภัยและฟรี
* **Cloudflare R2 / AWS S3 / Supabase Storage:** ค่าบริการต่ำมาก และมี CDN กระจายไฟล์ให้อัตโนมัติ

---

## 3. การปรับขนาดไฟล์สูงสุดบนเว็บเซิร์ฟเวอร์ (Nginx / Reverse Proxy Config)

ระบบตั้งค่าให้รับไฟล์ได้สูงสุด **25 MB** ต่อครั้ง หากใช้ Nginx เป็น Reverse Proxy ด้านหน้า จะต้องปรับคอนฟิกให้ Nginx อนุญาตไฟล์ขนาดใหญ่กว่า 1 MB (ค่าดีฟอลต์ของ Nginx คือ 1 MB ซึ่งจะทำให้ขึ้น error `413 Request Entity Too Large`)

### การตั้งค่าใน `/etc/nginx/sites-available/student-project`:
```nginx
server {
    listen 80;
    server_name project.college.ac.th;

    # ปรับขนาดไฟล์สูงสุดที่อนุญาตให้อัปโหลด (แนะนำ 35M - 50M)
    client_max_body_size 50M;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 4. การเปลี่ยนผ่านฐานข้อมูลจาก SQLite สู่ PostgreSQL (Database Migration)

ระบบปัจจุบันใช้ **SQLite** (`prisma/dev.db`) ซึ่งเหมาะสำหรับพัฒนาและทดสอบ แต่เมื่อขึ้น Production ที่มีนักศึกษาและอาจารย์ใช้งานพร้อมกัน (Concurrency / Heavy Write Requests) แนะนำให้เปลี่ยนไปใช้ **PostgreSQL**

### ขั้นตอนการเปลี่ยนไปใช้ PostgreSQL:
1. ปรับแก้ไฟล์ `prisma/schema.prisma`:
   ```prisma
   datasource db {
     provider = "postgresql" 
     url      = env("DATABASE_URL")
   }
   ```
2. ตั้งค่าตัวแปรใน `.env`:
   ```env
   DATABASE_URL="postgresql://db_user:db_password@localhost:5432/student_project_db?schema=public"
   ```
3. สั่งสร้างตารางและสร้าง Prisma Client:
   ```bash
   npx prisma db push
   # หรือ
   npx prisma migrate deploy
   ```
4. รันคำสั่งใส่ข้อมูลผู้ใช้เริ่มต้น:
   ```bash
   npm run seed:clean
   ```

---

## 5. ตัวแปรสภาพแวดล้อมที่จำเป็น (Environment Variables: .env)

สร้างไฟล์ `.env.production` บนเซิร์ฟเวอร์จริง โดยมีค่าตัวแปรที่สำคัญดังนี้:

```env
# พอร์ตและโหมดการทำงาน
NODE_ENV=production
PORT=3000

# ที่อยู่ฐานข้อมูล
DATABASE_URL="file:./prisma/prod.db" # กรณีใช้ SQLite
# DATABASE_URL="postgresql://user:pass@localhost:5432/project_db?schema=public" # กรณีใช้ PostgreSQL

# โดเมนของระบบ (ใช้สำหรับระบบ Preview และการแจ้งเตือน)
NEXT_PUBLIC_APP_URL="https://project.college.ac.th"

# ความปลอดภัยและการเข้ารหัส (หากมี Session Secret)
AUTH_SECRET="your-super-strong-random-secret-key-32-chars-min"
```

---

## 6. แนวทางการติดตั้งบนเซิร์ฟเวอร์จริง (VPS / On-Premise Ubuntu)

### ขั้นตอนการ Build และรันด้วย PM2 (Process Manager):
```bash
# 1. ติดตั้ง Dependencies สำหรับ Production
npm ci

# 2. ทำการ Build โปรเจกต์ Next.js
npm run build

# 3. ติดตั้ง PM2 สำหรับดูแลให้ระบบทำงานตลอดเวลา (Auto-restart)
sudo npm install -g pm2

# 4. สั่งเริ่มระบบ
pm2 start npm --name "student-project" -- start

# 5. ตั้งค่าให้ PM2 เริ่มทำงานอัตโนมัติเมื่อเซิร์ฟเวอร์เปิดเครื่องใหม่ (Reboot)
pm2 startup
pm2 save
```

### การตั้งค่า SSL ด้วย Let's Encrypt (HTTPS ฟรี):
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d project.college.ac.th
```

---

## 7. การรักษาความปลอดภัยและข้อกำหนด PDPA (Security & Data Privacy)

1. **การป้องกันการเข้าถึงไฟล์โดยตรง (Direct Access Prevention):**
   * ปัจจุบันไฟล์อยู่ใน `/public/uploads/` สามารถเข้าถึงได้ผ่าน URL ตรง
   * ในอนาคต หากต้องการความปลอดภัยขั้นสูงสุด สามารถย้ายไฟล์ออกจาก `/public` แล้วทำ **Route Handler (`/api/files/[id]`)** ที่ตรวจสอบว่าผู้ที่ขอเปิดไฟล์ เป็นสมาชิกในกลุ่ม, อาจารย์ที่ปรึกษา, หรืออาจารย์ประจำวิชาหรือไม่ ก่อนปล่อยสตรีมข้อมูลไฟล์
2. **ความเป็นส่วนตัวเมื่อใช้ External Viewer (Google/Microsoft):**
   * หากเล่มโครงงานมีข้อมูลความลับทางการค้า สิทธิบัตร หรือข้อมูลส่วนบุคคล (PDPA) **ไม่ควร** ส่ง URL ให้บริการภายนอกพรีวิว แนะนำให้ใช้ In-browser PDF Preview แบบที่ระบบมีอยู่ หรือให้ผู้ใช้ดาวน์โหลดเปิดในเครื่องโดยตรง

---

## 8. รายการตรวจสอบก่อนเปิดใช้งานจริง (Pre-Flight Checklist)

- [ ] **1. ล้างข้อมูลทดสอบ:** สั่งรัน `npm run seed:clean` เพื่อเตรียมระบบให้สะอาด ไม่มีกลุ่มทดสอบค้าง
- [ ] **2. อัปเดตรายชื่ออาจารย์และนักศึกษาจริง:** นำเข้ารหัสนักศึกษาและรายชื่ออาจารย์ของวิทยาลัยเข้าสู่ฐานข้อมูล
- [ ] **3. ตรวจสอบ Nginx `client_max_body_size 50M;`:** ทดสอบอัปโหลดไฟล์ขนาด 15–20 MB ว่าไม่ติด 413 Error
- [ ] **4. ตรวจสอบ HTTPS:** ติดตั้ง SSL Certificate เรียบร้อย เพื่อให้ระบบปลอดภัยและทำงานร่วมกับฟีเจอร์สมัยใหม่ได้สมบูรณ์
- [ ] **5. ทดสอบปุ่ม [👁️ ดูตัวอย่าง] และ [⬇️ ดาวน์โหลด]:** ทดสอบเปิดไฟล์ PDF ว่าเปิดอ่านได้เต็มตา และทดสอบว่าการแตะชื่อไฟล์ไม่ดาวน์โหลดซ้ำซ้อน
- [ ] **6. ตรวจสอบสิทธิ์ Two-Tier Review:** ตรวจสอบว่าอาจารย์ประจำวิชา (Instructor) และอาจารย์ที่ปรึกษา (Advisor) สามารถลงผลตรวจและระบบวนลูปได้อย่างถูกต้อง
- [ ] **7. ตั้งระบบ Backup ฐานข้อมูลและไฟล์อัปโหลด:** ตรวจสอบให้มีสคริปต์สำรองข้อมูลลง External Storage หรือ Google Drive รายวัน

---
*บันทึกโดย: ฝ่ายพัฒนาระบบบริหารจัดการวิชาโครงการ (Antigravity Assistant Engine)*

