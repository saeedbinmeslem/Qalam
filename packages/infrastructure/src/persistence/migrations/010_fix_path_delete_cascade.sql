-- ==============================================================================
-- مشروع قلم (Qalam) — الهجرة 010: إصلاح حذف المسار مع أسئلة الاختبارات (غير مدمّرة)
-- ==============================================================================
-- المشكلة: في الهجرة 005 أُنشئت قيود quiz_questions_concept_id_fkey و courses_concept_id_fkey
-- بصيغة NO ACTION غير مؤجَّلة (NOT DEFERRABLE). عند حذف مسار في Postgres تنطلق سلسلتا حذف
-- متوازيتان (learning_paths -> concepts) و (learning_paths -> courses -> modules -> lessons
-- -> quiz_questions)، فيُفحص قيد quiz_questions_concept_id_fkey قبل وصول الحذف التسلسلي
-- إلى quiz_questions، فيفشل حذف المسار. (وإن لم تُطبَّق نهاية الهجرة 005 فقد يبقى القيد RESTRICT.)
--
-- الحل: جعل القيدين NO ACTION DEFERRABLE INITIALLY DEFERRED حتى يُفحصا عند نهاية المعاملة
-- (COMMIT) بعد اكتمال جميع عمليات ON DELETE CASCADE. بذلك:
--   1) ينجح DELETE FROM public.learning_paths WHERE id = ... ذريًا في جملة واحدة.
--   2) يبقى حذف مفهوم مباشرًا ممنوعًا إذا كانت لا تزال هناك كورسات أو أسئلة تشير إليه،
--      وتبقى البيانات المحمية من الحذف العابر للمسارات.
-- شغّلها مرة واحدة في Supabase > SQL Editor (آمنة وقابلة لإعادة التشغيل).

BEGIN;

ALTER TABLE public.quiz_questions
    DROP CONSTRAINT IF EXISTS quiz_questions_concept_id_fkey;
ALTER TABLE public.quiz_questions
    ADD CONSTRAINT quiz_questions_concept_id_fkey
    FOREIGN KEY (concept_id) REFERENCES public.concepts(id)
    ON DELETE NO ACTION
    DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE public.courses
    DROP CONSTRAINT IF EXISTS courses_concept_id_fkey;
ALTER TABLE public.courses
    ADD CONSTRAINT courses_concept_id_fkey
    FOREIGN KEY (concept_id) REFERENCES public.concepts(id)
    ON DELETE NO ACTION
    DEFERRABLE INITIALLY DEFERRED;

COMMIT;
