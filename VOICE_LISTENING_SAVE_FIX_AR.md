# FITNESSO Voice — Continuous Listening & Real Save Fix

## Files changed
- `client/src/components/VoiceAssistant.jsx`: Browser recognition automatically restarts between completed commands. Handles unexpected silence stops, microphone errors, duplicate callbacks, and waits for processing before listening again. Catalog requests cached briefly; no catalog request required for Save/Navigation.
- `client/src/services/voiceCommands.js`: Recognize Egyptian Arabic and English phrases for saving the current meal.
- `client/src/services/voiceCommands.test.js`: New tests for Save intent.
- `client/src/components/FitnessoExtras.jsx`: Voice Save invokes real `POST /custom-meals`, refreshes saved meals after server success, and reports errors rather than pretending a save happened.

## تشغيل ويندوز (ثلاث نوافذ VS Code منفصلة)
1. Server: افتحي `server`، انسخي إعداداتك القديمة الآمنة إلى `.env`، وتأكدي من وجود `JWT_SECRET`. ثم `npm install` أول مرة، وبعدها `npm run dev`.
2. Client: افتحي `client`، واكتبي `npm install` أول مرة ثم `npm run dev`.
3. AI Service: افتحي `ai_service`، ثم `.venv\Scripts\activate.bat` لو البيئة موجودة. أول مرة: `py -m venv .venv` ثم `.venv\Scripts\activate.bat` و `python -m pip install -r requirements.txt`. التشغيل: `python -m uvicorn main:app --host 127.0.0.1 --port 8001`.
4. افتحي `http://localhost:5173/custom-meal`، اسمحي للميكروفون، واضغطي Start **مرة واحدة**. قولي «ضيف ٢٠٠ جرام فراخ»، وبعد اكتماله «غير الفراخ لـ ١٥٠ جرام»، ثم «احفظ الوجبة». راقبي قائمة My saved meals، ثم حدّثي الصفحة للتأكد من الحفظ في قاعدة البيانات.
5. اضغطي Stop لإيقاف الاستماع، أو Cancel لإلغاء أي نص غير منفذ.

## السلوك وحدوده
- المتصفح يقرر مدة مقطع الصوت؛ التطبيق يعاود تشغيل الاستماع بعد كل مقطع حتى Stop، أو بعد تكرار فشل التعرف على الكلام لفترة طويلة، أو عند رفض الإذن/فشل الخدمة.
- الأوامر يجب أن تكون واضحة ومطابقة للعمليات المدعومة؛ **ليس** كل فعل على الموقع قابلًا للصوت. حفظ الوجبات وإضافة/تعديل/حذف المكونات، التلخيص، التنقل، والاستعلامات الموجودة هي المدعومة. الطلبات والمدفوعات تستلزم مراجعة وتأكيد.
- الاعتماد على Web Speech API يعني أن الدقة تختلف حسب المتصفح والاتصال والميكروفون؛ لا يوجد ضمان لمعرفة كل صيغة عامية أو للعمل بدون إنترنت.
- التغييرات في My saved meals تتطلب تسجيل دخول المستخدم، واتصال MongoDB الحقيقي؛ لم يُنفذ اختبار حي بقاعدة بيانات المستخدم أو ميكروفونه.

## التحقق المنفذ
- `cd client && npm test`: 13/13 passed.
- `cd server && npm test`: 16/16 passed.
- JSX syntax transpilation: VoiceAssistant.jsx and FitnessoExtras.jsx passed.
- Frontend production build, real-browser microphone test, and MongoDB end-to-end persistence not verified here.
