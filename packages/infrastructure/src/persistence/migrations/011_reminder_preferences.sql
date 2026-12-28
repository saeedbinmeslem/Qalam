-- ==============================================================================
-- مشروع قلم (Qalam) — الهجرة 011: تفضيلات تذكيرات البريد والملخص الأسبوعي (PRD-14)
-- ملاحظة ترقيم: 010 محجوز للهجرة 010_fix_path_delete_cascade.sql
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.reminder_preferences (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    reminders_enabled BOOLEAN NOT NULL DEFAULT false,
    weekly_digest_enabled BOOLEAN NOT NULL DEFAULT false,
    last_reminder_sent_at TIMESTAMP WITH TIME ZONE,
    last_digest_sent_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS reminder_preferences_opted_in_idx
    ON public.reminder_preferences (reminders_enabled, weekly_digest_enabled)
    WHERE reminders_enabled = true OR weekly_digest_enabled = true;

ALTER TABLE public.reminder_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "المتعلم يدير تفضيلات تذكيره فقط"
    ON public.reminder_preferences
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
