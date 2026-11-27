-- إضافة حالة النشر/الاعتماد للمسارات والكورسات والوحدات والدروس
-- الافتراضي: غير منشور (false) لجميع السجلات القديمة والجديدة
-- المسار غير المنشور لا يظهر للمتعلمين؛ كل مستوى يُعتمد بشكل مستقل عن أبناءه

ALTER TABLE public.learning_paths ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.modules ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
