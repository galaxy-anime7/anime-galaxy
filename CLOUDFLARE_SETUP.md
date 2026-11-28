# إعداد Cloudflare لمشروع مجرة الأنمي

هذه الملاحظات تخص فرع التطوير `feature/cloudflare-stream-admin`. لا تنفّذ النشر أو ربط الإنتاج قبل مراجعة صاحب المشروع.

## 1. الموارد المطلوبة

- Cloudflare Pages للموقع والـFunctions، مع الإبقاء على `anime-galaxy.pages.dev`.
- Cloudflare Stream للفيديو.
- Cloudflare D1 باسم `anime-galaxy-db`.
- Cloudflare Access لحماية لوحة الإدارة وواجهات الإدارة.

لا يحتاج مسار الفيديو إلى R2؛ Stream يتولى رفع الفيديو ومعالجته وتشغيله.

## 2. قاعدة البيانات

1. أنشئ D1 database باسم `anime-galaxy-db`.
2. انسخ معرّف قاعدة البيانات إلى `database_id` في `wrangler.jsonc` بدلاً من النص المؤقت.
3. اربط قاعدة البيانات باسم binding هو `DB` في إعدادات Pages.
4. طبّق ترحيل `migrations/0001_create_episodes.sql` بعد مراجعة محتواه.

أوامر الترحيل موجودة في `package.json`. لا تستخدم الأمر remote قبل اعتماد المراجعة وتجهيز قاعدة الإنتاج.

## 3. Cloudflare Stream

1. فعّل Stream في حساب Cloudflare وتأكد من إعداد الفوترة وحدود الاستخدام.
2. أنشئ API Token مخصصاً للمشروع بصلاحية Stream:Edit على الحساب المقصود فقط.
3. احتفظ بالـToken في إعدادات Pages كـSecret باسم `CLOUDFLARE_API_TOKEN`.
4. أضف `CLOUDFLARE_ACCOUNT_ID` كمتغير بيئة في Pages.
5. لا تضف هذه القيم إلى Git أو ملفات JavaScript أو HTML.

إنشاء رابط الرفع يتم في Pages Function، أما بايتات الفيديو فترفع من المتصفح مباشرة إلى Stream باستخدام TUS. حجم القطعة مضبوط حالياً على 50 MiB، وهو حجم موصى به في توثيق Cloudflare؛ الحد الأدنى 5 MiB والحد الأقصى 200 MiB، ويجب أن تبقى القطع متساوية الحجم ما عدا القطعة الأخيرة.

## 4. حماية لوحة الإدارة بالبريد

1. أنشئ Access application من نوع Self-hosted للمسارات:
   - `anime-galaxy.pages.dev/admin*`
   - `anime-galaxy.pages.dev/api/admin/*`
2. فعّل One-time PIN (رمز لمرة واحدة عبر البريد).
3. أنشئ سياسة Allow لبريد المشرف المصرّح به فقط.
4. عيّن متغيري Pages:
   - `ACCESS_TEAM_DOMAIN`: نطاق فريق Access، مثل `team-name.cloudflareaccess.com` دون مسار.
   - `ACCESS_AUD`: Audience tag الخاص بتطبيق Access.
   - `ADMIN_EMAIL`: البريد المسموح له، بحروف صغيرة.
5. تتحقق الوظائف الخلفية من JWT وتطابق البريد مع `ADMIN_EMAIL`.

يجب أن تبقى واجهة الإدارة وواجهات `/api/admin/*` خلف Access. لا تضع webhook داخل حماية Access؛ Stream يحتاج إلى الوصول إليه مباشرة، ويُتحقق منه بتوقيع HMAC.

## 5. Stream Webhook

1. تذكّر أن Stream يسمح باشتراك webhook واحد فقط لكل حساب؛ افحص أي webhook موجود قبل تعديل الاشتراك حتى لا تستبدل تكاملاً آخر دون قصد. ثم سجّل عنوان webhook بعد ربط Pages Functions:
   `https://anime-galaxy.pages.dev/api/webhooks/stream`
2. اختر إشعارات تغيّر حالة الفيديو.
3. خزّن سر التوقيع الذي يوفّره Stream كـSecret باسم `STREAM_WEBHOOK_SECRET`.
4. اترك المسار متاحاً للوصول العام من ناحية Access، لأن التحقق يتم من ترويسة `Webhook-Signature` وتوقيع HMAC داخل الوظيفة.

لا تُظهر واجهة الموقع الحلقة إلا عندما تكون حالة Stream جاهزة، ونسبة المعالجة 100%، و`readyToStream` صحيحة.

## 6. متغيرات وأسرار Pages

المتغيرات:
- `CLOUDFLARE_ACCOUNT_ID`
- `ACCESS_TEAM_DOMAIN`
- `ACCESS_AUD`
- `ADMIN_EMAIL`

الأسرار:
- `CLOUDFLARE_API_TOKEN`
- `STREAM_WEBHOOK_SECRET`

اضبط القيم في بيئة Preview للاختبار أولاً. لا تشارك الأسرار في المحادثة أو المستودع.

## 7. فحوصات ما قبل الإطلاق

- التحقق من أن زائراً غير مسجل لا يستطيع فتح `/admin/` أو استدعاء `/api/admin/*`.
- التأكد من أن بريد المشرف فقط يستطيع الدخول.
- اختبار رفع ملف صغير ثم ملف يتجاوز 200MB.
- اختبار استكمال الرفع بعد انقطاع الشبكة وإعادة فتح الصفحة.
- التأكد من أن الفيديو لا يظهر قبل وصول webhook موثوق واكتمال المعالجة.
- اختبار تشغيل الفيديو على هاتف Android ومتصفح سطح المكتب.
- التحقق من عدم وجود أي API Token أو webhook secret في ملفات الموقع.
- مراجعة سجلات Pages وStream وD1 قبل أي نشر.

## ملاحظة

وجود هذه الملفات في فرع التطوير لا يعني أن خدمات Cloudflare أُنشئت أو رُبطت. إعداد الموارد والأسرار يتم في لوحة Cloudflare، ولا ينبغي نشر الموقع قبل إكمال هذه الخطوات ومراجعة الاختبارات.
