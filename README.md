# Fitnie ฟิตนี่ · วิ่ง + นับแคล 🏃‍♂️🍱

แอปออกกำลังกายที่รวม "จับเวลาวิ่งด้วย GPS" กับ "ไดอารี่แคลอรี่" ไว้ในแอปเดียว
ใช้ได้ทั้ง Android (ไฟล์ APK), iPhone (เว็บแอปเพิ่มลงหน้าจอโฮม) และคอม แต่ละคนมีบัญชีของตัวเอง ข้อมูลซิงก์ทุกเครื่อง

## ทำอะไรได้บ้าง

- **คำนวณแคลต่อวันของแต่ละคน**: อายุ เพศ ส่วนสูง น้ำหนัก % ไขมัน (BMR สูตร Mifflin-St Jeor / Katch-McArdle) ระดับกิจกรรม เป้าหมายลด/คง/เพิ่ม
  ได้ทั้งแคล โปรตีน คาร์บ ไขมัน น้ำ และจำนวนสัปดาห์ถึงเป้า ออกกำลังกายแล้วได้แคลคืน 0/50/100 % (เลือกได้)
- **จดอาหาร 5 แบบ**: ค้นหาเมนูไทย ~215 เมนู · ถ่ายรูปให้ AI (Claude Opus 5.6) บอกแคล · พิมพ์เล่าให้ AI ฟัง · สแกนบาร์โค้ด/QR (Open Food Facts + ฐานข้อมูลที่ผู้ใช้ช่วยกันเพิ่ม, ถ่ายฉลากให้ AI อ่านได้) · ใส่แคลเอง
- **จับเวลาวิ่ง/เดิน/ปั่น/เดินป่า ด้วย GPS**: แผนที่สด เพซ แยกรายกิโล เสียงบอกทุกกิโล หยุดอัตโนมัติ ล็อกหน้าจอ กดค้างเพื่อจบ บันทึกต่อได้ถ้าแอปปิดกลางทาง
  (แอป Android บันทึกต่อได้แม้ปิดจอ) · กิจกรรมอื่นใส่เองได้ (ยิม HIIT ว่ายน้ำ โยคะ ฯลฯ)
- **สถิติ**: สรุปรายสัปดาห์ สถิติวิ่งดีที่สุด (1 กม. / 5 กม. / ไกลสุด) กราฟน้ำหนัก BMI เกณฑ์เอเชีย นับวันต่อเนื่อง
- **ธีม 12 แบบ 4 สไตล์**: น่ารัก · เท่ · สวย · สบายตา (เปลี่ยนฟอนต์ มุมโค้ง เงา กระจก ไปตามสไตล์) + สติกเกอร์ Fluent Emoji 3D + มาสคอต "น้องฟิตนี่"
- **นาฬิกา**: หน้า "ฉัน" มีช่องเชื่อม Xiaomi/Redmi (ผ่าน Health Connect), Apple Watch (ผ่าน Apple Health), สายคาดอก Bluetooth และ Strava — ยังเป็น "เร็ว ๆ นี้" (เฟสถัดไป)
- ใช้ออฟไลน์ได้ เก็บในเครื่องก่อนแล้วค่อยซิงก์ · สำรอง/นำเข้าเป็นไฟล์ JSON ได้

## โครงสร้าง

| โฟลเดอร์ | คืออะไร |
|---|---|
| `src/` | ตัวแอป (HTML/CSS/JS) — แก้ที่นี่ |
| `www/` | ไฟล์ที่ build แล้ว (สร้างด้วย `npm run build` ไม่ต้องแก้) |
| `android/` | โปรเจกต์ Android (Capacitor) สำหรับทำ APK |
| `server/` | เซิร์ฟเวอร์ Cloudflare Worker + D1: บัญชี ซิงก์ AI บาร์โค้ด |
| `tools/` | build, ไอคอน, สติกเกอร์, ทดสอบ |

## ลองในคอม

ดับเบิลคลิก **`run-local.bat`** → เปิด `http://127.0.0.1:5174/` (ใช้ได้ครบยกเว้นบัญชี/AI ซึ่งต้องมีเซิร์ฟเวอร์)

## เอาขึ้นออนไลน์ (ฟรี)

1. **เซิร์ฟเวอร์** (Cloudflare Workers ฟรี): ในโฟลเดอร์ `server` รัน `powershell -ExecutionPolicy Bypass -File deploy.ps1`
   สร้างฐานข้อมูล อัปโหลดเซิร์ฟเวอร์ แล้วเขียนที่อยู่เซิร์ฟเวอร์ลง `src/js/config.js` ให้เอง
2. **AI นับแคลจากรูป** (เสียเงินตามจริง ~0.5 บาท/รูป): สร้าง API key ที่ <https://platform.claude.com> → เติมเครดิต
   → วางคีย์อย่างเดียวในไฟล์ `server/.anthropic-key` → รัน `deploy.ps1` ซ้ำ
   (ใช้รุ่น `claude-opus-5-6` เปิด fallback อัตโนมัติเมื่อโมเดลปฏิเสธ จำกัด 25 ครั้ง/คน/วัน และ 300 ครั้ง/วันทั้งระบบ ปรับได้ใน `server/wrangler.toml`)
3. **แอปบนเว็บ** (GitHub Pages ฟรี): `powershell -ExecutionPolicy Bypass -File publish.ps1`
4. **APK Android**: `powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1` → `dist\Fitnie-<version>.apk`
   แล้ว `publish.ps1 -Release` แนบไฟล์ไว้ใน GitHub Releases ชื่อ `Fitnie.apk` เสมอ
   ลิงก์โหลดจึงไม่เปลี่ยนทุกเวอร์ชัน: `https://github.com/<ชื่อ>/fitnie/releases/latest/download/Fitnie.apk`
   (`publish.ps1` ตั้งลิงก์แอปกับลิงก์ APK ใน `src/js/config.js` ให้ตรงกับชื่อ GitHub เอง ถ้ามันเปลี่ยนค่า ให้ build APK ใหม่)

> ⚠️ **สำรองกุญแจเซ็นแอป** `android/fitnie-release.jks` และ `android/keystore.properties` ไว้ที่ปลอดภัย (ไม่อยู่ใน git)
> ถ้าหาย จะอัปเดตแอปทับของเดิมไม่ได้ ต้องลบแอปแล้วติดตั้งใหม่ (ข้อมูลในบัญชียังอยู่)

## ติดตั้งลงเครื่อง

| เครื่อง | วิธี |
|---|---|
| Android | เปิดลิงก์แอปใน Chrome → กด **โหลดแอป Android (APK)** → เปิดไฟล์ → อนุญาต "ติดตั้งแอปจากแหล่งนี้" (หรือกด "ติดตั้งแอป" ในเมนู Chrome ก็ได้ แต่บันทึกวิ่งต้องเปิดจอไว้) |
| iPhone / iPad | เปิดลิงก์แอปใน **Safari** → ปุ่มแชร์ → **เพิ่มไปยังหน้าจอโฮม** (บันทึกวิ่งต้องเปิดจอไว้) |
| คอม | เปิดลิงก์ใน Chrome/Edge → ไอคอนติดตั้งที่แถบที่อยู่ |

**ชวนเพื่อน**: หน้า "ฉัน" → **ชวนเพื่อนมาใช้ Fitnie** → ส่งลิงก์ทาง LINE ได้เลย
เพื่อนเปิดลิงก์เดียวกันนี้ แล้วเลือกวิธีติดตั้งตามเครื่องของตัวเอง แต่ละคนสมัครบัญชีของตัวเอง ข้อมูลไม่ปนกัน
อัปเดตแอป Android: โหลด APK ใหม่จากลิงก์เดิมแล้วติดตั้งทับ ข้อมูลไม่หาย

## ทดสอบ

```
node tools/test_calc.mjs                 # สูตรคำนวณ + ตัวบันทึก GPS (43 ข้อ)
cd server && npm run dev                 # เซิร์ฟเวอร์ในเครื่อง (AI จำลอง)
node server/test/test_api.mjs            # API 42 ข้อ
node tools/build.mjs && node tools/test_ui.mjs   # เปิดแอปจริงใน Chrome จำลองมือถือ + ซิงก์ 2 เครื่อง
```

## เครดิต

สติกเกอร์ [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT) · แผนที่ [OpenFreeMap](https://openfreemap.org) / © OpenStreetMap ·
ข้อมูลสินค้า [Open Food Facts](https://world.openfoodfacts.org) (ODbL) · แผนที่ [MapLibre GL JS](https://maplibre.org) · สแกนบาร์โค้ด [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) และ Google ML Kit ·
ฟอนต์ Kanit, Prompt, Mali, IBM Plex Sans Thai Looped (SIL OFL) · AI โดย Claude (Anthropic)
