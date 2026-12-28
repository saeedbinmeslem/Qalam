-- ==============================================================================
-- مشروع قلم (Qalam) — الهجرة 013: التمارين العملية البرمجية (PRD-15 — Python & C++)
-- ملاحظة ترقيم: 010 حذف المسارات، 011 تفضيلات التذكيرات، 012 قياس الأثر.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.exercises (
    id VARCHAR(100) PRIMARY KEY,
    path_id VARCHAR(100) REFERENCES public.learning_paths(id) ON DELETE CASCADE NOT NULL,
    lesson_id VARCHAR(100) REFERENCES public.lessons(id) ON DELETE CASCADE NOT NULL,
    concept_id VARCHAR(100) REFERENCES public.concepts(id) ON DELETE CASCADE NOT NULL,
    title VARCHAR(255) NOT NULL,
    prompt TEXT NOT NULL,
    language VARCHAR(20) NOT NULL CHECK (language IN ('python', 'cpp')),
    starter_code TEXT NOT NULL DEFAULT '',
    test_cases JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS exercises_lesson_idx ON public.exercises (lesson_id);
CREATE INDEX IF NOT EXISTS exercises_language_status_idx ON public.exercises (language, status);

ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;

-- ملاحظة أمنية: عمود test_cases قد يحتوي حالات اختبار مخفية (isHidden: true)،
-- لذا تُقرأ وتُصحَّح التمارين من الخادم بمفتاح الخدمة فقط وتُحجب القراءة المباشرة من المتصفح.
CREATE POLICY "لا وصول مباشر للتمارين من المتصفح"
    ON public.exercises
    FOR SELECT
    USING (false);
