-- ==============================================================================
-- مشروع قلم (Qalam) — الهجرة 012: جدول مجموعات الدراسة التجريبية لقياس الأثر (PRD-16)
-- ملاحظة ترقيم: 010 محجوز لإصلاح حذف المسارات، و011 محجوز لتفضيلات التذكيرات.
-- الوصول لهذا الجدول عبر service_role في الخادم فقط خلف requireAdmin.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.study_participants (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    cohort TEXT NOT NULL DEFAULT 'organic' CHECK (cohort IN ('qalam', 'control', 'organic')),
    pre_test_score NUMERIC CHECK (pre_test_score IS NULL OR (pre_test_score >= 0 AND pre_test_score <= 100)),
    post_test_score NUMERIC CHECK (post_test_score IS NULL OR (post_test_score >= 0 AND post_test_score <= 100)),
    satisfaction_rating INT CHECK (satisfaction_rating IS NULL OR satisfaction_rating BETWEEN 1 AND 5),
    notes TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS study_participants_cohort_idx
    ON public.study_participants (cohort);

-- تفعيل RLS دون سياسات عامة: لا يقرأ ولا يعدّل إلا الخادم بمفتاح الخدمة بعد التحقق من المدير
ALTER TABLE public.study_participants ENABLE ROW LEVEL SECURITY;
