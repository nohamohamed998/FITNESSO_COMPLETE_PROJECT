# تشغيل حساب Admin في FITNESSO

1. افتحي `server/.env` وتأكدي أن `MONGODB_URI` صحيح. اختاري `ADMIN_EMAIL` بصيغة بريد صحيحة، مثل `admin@fitnesso.local`، وضعي `ADMIN_PASSWORD` جديدًا قويًا (12 حرفًا على الأقل). **لا ترسلي كلمة المرور لأي شخص.**
2. افتحي Terminal في VS Code داخل مجلد `server` (وليس `client`).
3. شغّلي `npm install` إذا لم تكوني ثبّتِ الحزم من قبل، ثم `npm run admin:setup`.
4. بعد ظهور `Admin account created successfully` أو `Admin password updated successfully` شغّلي `npm run dev`، وسجّلي الدخول بالبريد وكلمة المرور من `.env`.

**مهم:** الأمر `npm run admin:setup` يعدّل حساب الـ Admin فقط، ولا يمسح الوجبات أو العملاء أو الخطط. لا تشغّلي `npm run seed` لمجرد إصلاح تسجيل دخول Admin لأنه يحدث بيانات الوجبات أيضًا.

لو ظهر `401` بعد نجاح إعداد الحساب، راجعي أنك تدخلين نفس البريد والباسورد بالضبط، وأعيدي تشغيل السيرفر. لو ظهر خطأ في الاتصال بقاعدة البيانات، تأكدي من `MONGODB_URI` واتصال MongoDB Atlas.

**أمان:** كلمة المرور القديمة ظهرت في صورة؛ استخدمي كلمة مرور جديدة. لا تضعي ملف `.env` في GitHub أو تشاركيه.
