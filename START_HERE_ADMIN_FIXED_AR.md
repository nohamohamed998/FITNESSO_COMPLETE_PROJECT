# FITNESSO - Admin Login Fix

ده مشروع كامل (client + server)، مش مجرد ملف تعديل.

## 1) إعداد قاعدة البيانات
- افتحي `server/.env.example` وانسخيها باسم `server/.env`.
- اكتبي MONGODB_URI الحقيقي من MongoDB Atlas (من غير مشاركته مع أي حد).
- اختاري ADMIN_EMAIL و ADMIN_PASSWORD (على الأقل 12 حرف) و JWT_SECRET قوي.
- متحطيش كلمة المرور بين علامتي اقتباس، ومتبعتيش ملف `.env`.

## 2) تشغيل السيرفر
من نافذة VS Code المفتوحة على `server`:
```
npm install
npm run dev
```
لو اتصال Atlas سليم، هتلاقي في Terminal رسالتين من دول:
```
MongoDB connected: .../fitnesso_db
[ADMIN SETUP] Admin created: ...
FITNESSO API running at http://localhost:5000
```
أو `[ADMIN SETUP] Admin ready` أو `Admin password synced with .env`.
**في وضع التطوير فقط** حساب الأدمن بيتعمل/يتحدث تلقائيًا من `.env` بمجرد تشغيل السيرفر. ده مش بيحوّل أي عميل موجود إلى أدمن.

## 3) تشغيل Client
في نافذة VS Code المفتوحة على `client`:
```
npm install
npm run dev
```
افتحي http://localhost:5173/login وسجّلي الدخول بالإيميل والباسورد اللي انتي كتبتيهم في `server/.env` (مش كلمات المرور الموجودة في ملف المثال).
بعد الدخول بحساب admin الموقع يحولك تلقائيًا إلى `/admin`.

## 4) لو فيه مشكلة
- افتحي http://localhost:5000/api/health ولازم `database` تكون `connected`.
- لو `Invalid email or password` راجعي إن السيرفر شغال من النسخة الجديدة، وإن رسائل `[ADMIN SETUP]` ظهرت وإن الحساب اسمه نفس ADMIN_EMAIL.
- لو port 5000 مستخدم قبل كده، اقفلي السيرفر القديم `Ctrl+C` قبل ما تشغلي الجديد، وإلا Client ممكن يكلّم السيرفر القديم.
- تقدري تشغّلي `npm run admin:setup` يدويًا؛ بيعمل verification للحساب على نفس قاعدة البيانات.
- لتعبئة مكونات Build a meal: `npm run seed` من داخل server (يعدّل بيانات تجريبية موجودة بنفس المعرفات).

## أمن
ميزة التحديث التلقائي للـ Admin مقصورة على البيئة المحلية غير الإنتاجية، وتحتاج اتصال MongoDB وبيانات اعتماد موجودة على السيرفر. متشاركيش `.env` أو ترفعيه على GitHub.
