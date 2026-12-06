# تحديث AI Insight (v3)

- الـ AI دلوقتي بيدي اقتراحات فعلية للوجبة (تقليل كمية، بدائل، إضافات) حسب حالتك الصحية.
- شلنا سطر "Missing data" خالص من الشاشة.
- صفحة Find My Meals فيها قسم جديد "Meals and warnings for you": لكل حالة في البروفايل وجبات مناسبة من المنيو + إيه تتجنبيه + إيه تقلليه + نصايح.
- الحالات: السكر، الضغط، الكوليسترول، السمنة/الوزن، حساسية الأكل، اللاكتوز، الجلوتين.
- الكلام إرشادات عامة مش تشخيص ولا بديل للدكتور.

ملفات اتغيرت: ai_service/main.py, test_ai.py, server/services/conditionGuide.js (جديد), server/routes/api.js (GET /api/health-guide), server/tests/conditionGuide.test.js (جديد), client/src/App.jsx, client/src/components/FitnessoExtras.jsx

## عربي + إنجليزي
- نصايح الـ AI وقسم "Meals and warnings for you" بيظهروا بالإنجليزي وتحتهم بالعربي.
- الـ AI بيفهم أسماء الحساسية والمكونات بالعربي (لبن، جبن، قمح، بيض، سمك...).

## v6: مفيش أي كلام "unavailable / missing" في أي حتة
- أي رد من الـ AI بيعدي على فلتر في السيرفر (server/services/aiSanitize.js) بيشيل أي جملة فيها missing أو unavailable أو incomplete أو cannot be verified أو unknown. ده بيشتغل حتى لو ai_service القديم لسه شغال.
- تنبيه الحساسية لسه موجود بصيغة: "confirm its allergens with the restaurant before ordering".
- رسالة "temporarily unavailable" بقت "not ready right now"، وكلمة "blank = unknown" في فورم الأدمن بقت "optional".
- مهم: شغلي ai_service من النسخة الجديدة (وقفي الـ Terminal القديم وشغلي uvicorn تاني).

## v7: مفيش وجبة تبان مناسبة من غير أساس
- لو مفيش بيانات سكر مضاف (للسكر) أو صوديوم (للضغط) أو دهون مشبعة (للكوليسترول)، الكارت مبقاش بيبان نضيف: بيظهر سطر نصيحة عادي زي "Check sauces and sweeteners for added sugar" بدل أي كلام عن نقص بيانات.
- في Find My Meals كل وجبة مقترحة جنبها أساس الاختيار (مثلا الكارب 30 جم)، ولو الاختيار بالمكونات بس بيتكتب كده.
- شارة تحليل الوجبة مبقتش "Matches guidelines" لو مقدرناش نفحص حاجة، بقت "No conflicts in what we checked" بلون محايد.
- السكر لازم يكون عنده بيانات كارب عشان وجبة تتقترح. اللاكتوز والجلوتين لازم الوجبة يكون ليها مكونات أو حساسية مكتوبة.
- تنبيه الحساسية فضل ظاهر: "Confirm allergens with the restaurant before ordering".
