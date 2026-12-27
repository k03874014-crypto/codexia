# Codexia Platform (Modular Architecture v4)

تم تنظيم المشروع إلى ملفات مستقلة وتطبيق التحسينات المطلوبة:

- `index.html`: الهيكل الرئيسي للصفحة وتضمين ملفات التنسيق والسكربتات.
- `env-config.js`: إعدادات Supabase و Storage ونقطة التحقق الخلفية للمالك.
- `styles/codexia-core.css`: تنسيقات الواجهة والبطاقات واللوحات.
- `styles/studio.css`: تنسيقات معمل التشغيل المباشر (Codexia Studio) والاختبار التلقائي.
- `js/config-and-data.js`: الإعدادات، المسارات، الكورسات، والترجمة (مع تعطيل التصفير التلقائي افتراضياً).
- `js/cloud-and-owner.js`: المزامنة السحابية مع Supabase، رفع الملفات إلى Supabase Storage، والتحقق الخلفي للمالك.
- `js/studio.js`: محرك المعمل، التبويبات المرتبطة عبر `data-*` و `addEventListener`، والتنفيذ المعزول.
- `js/app.js`: منطق الدروس والتفاعل، قفل الامتحان الذكي، ونافذة الترحيب الذكية.
- `supabase/schema-and-rls.sql`: مخطط الجداول وسياسات الأمان (`RLS`) ودالة التحقق.
