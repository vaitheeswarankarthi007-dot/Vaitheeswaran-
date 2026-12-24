-- =============================================================================
-- CHATBYET – Smart College Management Platform
-- Complete PostgreSQL + Supabase Auth + RLS + Storage + Realtime Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Institutional Role Enumeration (All 6 requested roles)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'chatbyet_role') THEN
    CREATE TYPE public.chatbyet_role AS ENUM (
      'super_admin',
      'principal',
      'hod',
      'staff',
      'student',
      'alumni'
    );
  END IF;
END $$;

-- 2. User Profiles linked to auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role public.chatbyet_role NOT NULL DEFAULT 'student',
  register_or_staff_id TEXT UNIQUE,
  department TEXT NOT NULL DEFAULT 'Computer Science',
  year_label TEXT DEFAULT 'III Year',
  section_name TEXT DEFAULT 'A',
  graduation_year INTEGER,
  avatar_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Module 1: Hostel / Day Scholar Management
CREATE TABLE IF NOT EXISTS public.hostel_allocations (
  id BIGSERIAL PRIMARY KEY,
  student_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Hostel', 'Day Scholar')),
  hostel_name TEXT DEFAULT '',
  block_name TEXT DEFAULT '',
  room_number TEXT DEFAULT '',
  bus_route TEXT DEFAULT '',
  boarding_stop TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hostel_leave_requests (
  id BIGSERIAL PRIMARY KEY,
  student_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('Weekend Outpass', 'Medical Leave', 'Home Visit', 'Emergency')),
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  destination TEXT DEFAULT '',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id),
  review_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (to_date >= from_date)
);

-- 4. Module 2: Digital ID Card
CREATE TABLE IF NOT EXISTS public.digital_id_cards (
  id BIGSERIAL PRIMARY KEY,
  student_profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  register_number TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  year_label TEXT NOT NULL,
  section_name TEXT NOT NULL DEFAULT 'A',
  blood_group TEXT DEFAULT 'O+',
  photo_url TEXT DEFAULT '',
  qr_token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  verified_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at TIMESTAMPTZ,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Module 3: Alumni Meet
CREATE TABLE IF NOT EXISTS public.alumni_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  graduation_year INTEGER NOT NULL CHECK (graduation_year BETWEEN 1975 AND 2035),
  department TEXT NOT NULL,
  company TEXT DEFAULT '',
  designation TEXT DEFAULT '',
  city TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.alumni_events (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time TEXT NOT NULL,
  venue TEXT NOT NULL,
  batch_focus TEXT NOT NULL DEFAULT 'All Batches',
  description TEXT NOT NULL,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.alumni_event_registrations (
  id BIGSERIAL PRIMARY KEY,
  event_id BIGINT NOT NULL REFERENCES public.alumni_events(id) ON DELETE CASCADE,
  attendee_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  attendee_name TEXT NOT NULL,
  attendee_email TEXT NOT NULL,
  graduation_year INTEGER NOT NULL,
  department TEXT NOT NULL,
  guests INTEGER NOT NULL DEFAULT 0 CHECK (guests BETWEEN 0 AND 5),
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, attendee_email)
);

CREATE TABLE IF NOT EXISTS public.alumni_announcements (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.alumni_gallery (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  batch_label TEXT NOT NULL,
  caption TEXT NOT NULL,
  image_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Module 4: Smart Timetable (Monday to Saturday)
CREATE TABLE IF NOT EXISTS public.smart_timetable_slots (
  id BIGSERIAL PRIMARY KEY,
  department TEXT NOT NULL,
  semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 8),
  section_name TEXT NOT NULL DEFAULT 'A',
  day_of_week TEXT NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
  period_number INTEGER NOT NULL CHECK (period_number BETWEEN 1 AND 8),
  time_slot TEXT NOT NULL,
  subject_code TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  faculty_name TEXT NOT NULL,
  room_name TEXT NOT NULL,
  room_type TEXT NOT NULL DEFAULT 'Classroom' CHECK (room_type IN ('Classroom', 'Laboratory')),
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (department, semester, section_name, day_of_week, period_number)
);

CREATE TABLE IF NOT EXISTS public.platform_notifications (
  id BIGSERIAL PRIMARY KEY,
  target_role TEXT NOT NULL DEFAULT 'all',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'timetable',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger to notify users automatically whenever timetable updates
CREATE OR REPLACE FUNCTION public.notify_on_timetable_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.platform_notifications (target_role, title, body, category)
  VALUES (
    'all',
    format('Timetable Updated: %s Period %s', NEW.day_of_week, NEW.period_number),
    format('%s (%s) in %s (%s) with %s at %s', NEW.subject_code, NEW.subject_name, NEW.room_name, NEW.room_type, NEW.faculty_name, NEW.time_slot),
    'timetable'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_smart_timetable_notify ON public.smart_timetable_slots;
CREATE TRIGGER trg_smart_timetable_notify
AFTER INSERT OR UPDATE ON public.smart_timetable_slots
FOR EACH ROW
EXECUTE FUNCTION public.notify_on_timetable_change();

-- Helper function checking privileged campus roles
CREATE OR REPLACE FUNCTION public.is_campus_leader()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('super_admin', 'principal', 'hod', 'staff')
  );
$$;

-- Enable Row Level Security (RLS) on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hostel_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hostel_leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digital_id_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alumni_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_timetable_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "profiles_read_own_or_leader" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_campus_leader());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "hostel_select_own_or_leader" ON public.hostel_allocations
  FOR SELECT USING (student_profile_id = auth.uid() OR public.is_campus_leader());
CREATE POLICY "hostel_upsert_own_or_leader" ON public.hostel_allocations
  FOR ALL USING (student_profile_id = auth.uid() OR public.is_campus_leader())
  WITH CHECK (student_profile_id = auth.uid() OR public.is_campus_leader());

CREATE POLICY "hostel_leave_select" ON public.hostel_leave_requests
  FOR SELECT USING (student_profile_id = auth.uid() OR public.is_campus_leader());
CREATE POLICY "hostel_leave_insert_student" ON public.hostel_leave_requests
  FOR INSERT WITH CHECK (student_profile_id = auth.uid() OR public.is_campus_leader());
CREATE POLICY "hostel_leave_review_leader" ON public.hostel_leave_requests
  FOR UPDATE USING (public.is_campus_leader());

CREATE POLICY "digital_id_select" ON public.digital_id_cards
  FOR SELECT USING (student_profile_id = auth.uid() OR public.is_campus_leader());
CREATE POLICY "digital_id_manage" ON public.digital_id_cards
  FOR ALL USING (student_profile_id = auth.uid() OR public.is_campus_leader())
  WITH CHECK (student_profile_id = auth.uid() OR public.is_campus_leader());

CREATE POLICY "alumni_profiles_public_read" ON public.alumni_profiles
  FOR SELECT USING (TRUE);
CREATE POLICY "alumni_profiles_own_write" ON public.alumni_profiles
  FOR ALL USING (user_id = auth.uid() OR public.is_campus_leader())
  WITH CHECK (user_id = auth.uid() OR public.is_campus_leader());

CREATE POLICY "alumni_events_read" ON public.alumni_events
  FOR SELECT USING (TRUE);
CREATE POLICY "alumni_events_leader_write" ON public.alumni_events
  FOR ALL USING (public.is_campus_leader())
  WITH CHECK (public.is_campus_leader());

CREATE POLICY "alumni_rsvp_read" ON public.alumni_event_registrations
  FOR SELECT USING (attendee_user_id = auth.uid() OR public.is_campus_leader());
CREATE POLICY "alumni_rsvp_insert" ON public.alumni_event_registrations
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "alumni_announcements_read" ON public.alumni_announcements
  FOR SELECT USING (TRUE);
CREATE POLICY "alumni_announcements_leader" ON public.alumni_announcements
  FOR ALL USING (public.is_campus_leader())
  WITH CHECK (public.is_campus_leader());

CREATE POLICY "alumni_gallery_read" ON public.alumni_gallery
  FOR SELECT USING (TRUE);
CREATE POLICY "alumni_gallery_insert" ON public.alumni_gallery
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "timetable_read_all" ON public.smart_timetable_slots
  FOR SELECT USING (TRUE);
CREATE POLICY "timetable_leader_write" ON public.smart_timetable_slots
  FOR ALL USING (public.is_campus_leader())
  WITH CHECK (public.is_campus_leader());

CREATE POLICY "notifications_read_all" ON public.platform_notifications
  FOR SELECT USING (TRUE);

-- Storage Buckets for Student ID Photos & Alumni Reunion Gallery
INSERT INTO storage.buckets (id, name, public)
VALUES ('id-photos', 'id-photos', TRUE),
       ('alumni-gallery', 'alumni-gallery', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Enable Supabase Realtime publications
ALTER PUBLICATION supabase_realtime ADD TABLE public.smart_timetable_slots;
ALTER PUBLICATION supabase_realtime ADD TABLE public.hostel_leave_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_notifications;
