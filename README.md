# Antonius-solution 1.2.1

ชุดคำสั่งสำหรับผู้ช่วยเขียนโค้ดที่คุยภาษาไทย วางแผนทีละเรื่อง เก็บข้อตกลงในโปรเจกต์ และหยุดรอตรวจงาน ใช้ Node.js 20 ขึ้นไป ไม่มีแพ็กเกจเสริม

[คู่มือติดตั้งและใช้งาน](START-TH.md) · [แผนพัฒนา](docs/Main_Plan.md) · [ผลตรวจ](docs/Main_Progress.md) · [ตัว Skill](antonius-solution/SKILL.md)

## 1.2.1 บน Windows

แก้การอ่านส่วนหัว SKILL.md และการสร้างข้อมูลทดสอบเมื่อ checkout เป็น CRLF ทดสอบทั้ง LF และ CRLF บนทุกระบบ การเขียนแผนและประวัติต้องรักษารูปแบบบรรทัดเดิมของผู้ใช้

เปิด PowerShell ในโฟลเดอร์ repo ที่ติดตั้งไว้ ตรวจงานค้างก่อนดึงการเปลี่ยนแปลงด้วย `git pull --ff-only` บน branch `feat/workflow-1.2` เมื่ออัปเดตสำเร็จ สั่ง

```powershell
node -p "require('./antonius-solution/manifest.json').version"
node --test antonius-solution/scripts/tests/cli.test.mjs
```

ใช้ Node.js 20 ขึ้นไปและ Git เกณฑ์ผ่านคือ fail 0 ดูชื่อข้อที่ข้ามด้วย บน Windows ที่ไม่อนุญาตให้สร้าง junction จะข้ามการทดสอบลิงก์พร้อมรายงานเหตุผล ไม่ต้องเปลี่ยนการตั้งค่า Git ทั้งเครื่อง หรือแปลงไฟล์เอกสารเดิมของโปรเจกต์

## ลองรุ่นนี้บน Mac ที่ติดตั้ง 1.1 ไว้แล้ว

ถ้า OpenCode เชื่อมกับโฟลเดอร์ใน repo ด้วย symlink เดิม ดูชื่อ branch และงานค้างก่อน เปลี่ยน branch เฉพาะตอนที่เก็บงานในเครื่องเรียบร้อยแล้ว

```bash
cd "$HOME/Documents/Skill/Antonius-solution" &&
git status --short --branch
```

```bash
git fetch origin &&
git switch feat/workflow-1.2 &&
git pull --ff-only &&
node -p "require('./antonius-solution/manifest.json').version" &&
node --test antonius-solution/scripts/tests/cli.test.mjs
```

เมื่อเห็น `1.2.1` และผลเทสผ่าน ให้เริ่มแชตใหม่ในโฟลเดอร์งานจริง ถ้าใช้ Git clone แบบ single-branch ให้ดึง branch ด้วย `git fetch origin refs/heads/feat/workflow-1.2:refs/remotes/origin/feat/workflow-1.2` ก่อนสร้าง branch ในเครื่อง

## สิ่งที่เปลี่ยนใน 1.2

| ต้องการทำอะไร | วิธีใช้ |
|---|---|
| เปิดแชตใหม่ | พิมพ์ “ทำต่อ” ให้ AI อ่านกฎแล้วใช้ `resume` เพื่อหาเรื่องที่ค้าง |
| ตอบสั้น ๆ | หลังเห็น D-xx และตัวเลือก ตอบ `b` ได้ ถ้าตัวเลือกเปลี่ยน ระบบจะให้ทวนคำถาม |
| ค้นของเดิมก่อนสร้าง | `registry find "Button"` ค้นในตารางเดิม แล้วตรวจผู้เรียกในซอร์สอีกครั้ง |
| หยุดรอตรวจ | `finish` รวมทะเบียนและบันทึกงาน ปฏิเสธรหัสซ้ำก่อนเขียน ไม่สั่งเทสหรือรับงานแทนผู้ใช้ |
| ย้อนงาน | หลังคืนไฟล์ `resume` จะแจ้งให้ตรวจซ้ำ สถานะรอตรวจเดิมใช้ยืนยันผลหลังย้อนงานไม่ได้ |

## ลองกับโปรเจกต์ที่มีอยู่

ใน Terminal ที่เปิดใน **รากโปรเจกต์เป้าหมาย** เช่น โฟลเดอร์คลังสินค้า ให้ตรวจแบบอ่านอย่างเดียวก่อน

```bash
CLI="$HOME/.config/opencode/skills/antonius-solution/scripts/cli.mjs"
node "$CLI" resume
```

ถ้าเห็น `preview-migration` ให้ดู `node "$CLI" migrate` และอ่าน [วิธีอัปเกรด](START-TH.md) ก่อนเปลี่ยนไฟล์ คำสั่งย้ายรุ่นรักษากฎที่เขียนเองไว้ โปรเจกต์ที่มีตารางรูปแบบเก่าจะขอให้ตรวจแผนหากอ่านสถานะไม่ได้

## ตรวจเฉพาะกรณีที่สนใจ

รันจากราก repo ที่มี README นี้

```bash
node --test --test-name-pattern="warehouse planning" antonius-solution/scripts/tests/cli.test.mjs
ANTONIUS_BENCH=1 node --test --test-name-pattern="measure resume" antonius-solution/scripts/tests/cli.test.mjs
```

บรรทัดแรกจำลองการยืนยันสองข้อและเปิดคำถามที่สามในโปรเซสใหม่ บรรทัดที่สองวัดขนาดและเวลาค่ากลางของการเรียก CLI บนเครื่องนี้ ผลจริงใน OpenCode ยังขึ้นกับโมเดล เครื่องมือ และบริบทของโปรเจกต์

ชุดทดสอบทำงานในโฟลเดอร์ย่อยชั่วคราวของ `antonius-solution/scripts/tests/` และล้างเมื่อจบ ไฟล์เสริม `verify-antonius.mjs` ที่แจกแยกสำหรับ 1.1 ตรวจรุ่นแบบเจาะจง ให้ใช้ชุดเทสใน repo นี้สำหรับ 1.2
