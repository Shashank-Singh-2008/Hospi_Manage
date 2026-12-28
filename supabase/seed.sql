-- Carewell Hospital Management System — Core Reference Seed Data (PostgreSQL / Supabase)
-- Execute after running supabase/schema.sql.
-- Note: This file seeds core reference records only (departments, wards, and hospital_settings).
-- For the full fictional demo dataset (users, doctors, patients, beds, appointments,
-- admissions, bills, and payments), let the app auto-seed on first request with DATABASE_URL set,
-- or run `npm run db:seed -- --force`.

insert into public.departments (name, code, floor, description) values
  ('General Medicine', 'MED', 'Ground Floor', 'Primary internal medicine and outpatient care'),
  ('Cardiology', 'CARD', '2nd Floor', 'Interventional and preventive cardiac care unit'),
  ('Orthopedics', 'ORTH', '2nd Floor', 'Joint replacement, trauma care, and physiotherapy'),
  ('Pediatrics', 'PED', '1st Floor', 'Neonatal, infant, and adolescent healthcare'),
  ('Gynecology', 'GYN', '1st Floor', 'Obstetrics, maternity, and women''s health services'),
  ('Neurology', 'NEUR', '3rd Floor', 'Stroke care, neurodiagnostics, and clinical neurology'),
  ('Emergency & Critical Care', 'EMER', 'Ground Floor', '24x7 trauma triage, stabilization, and ICU escalation')
on conflict (code) do nothing;

insert into public.wards (name, code, floor, ward_type, daily_rate, description) values
  ('General Ward A', 'GWA', '1st Floor', 'General', 1500, 'Multi-bed general inpatient ward'),
  ('Semi-Private Ward B', 'SPB', '2nd Floor', 'Semi-Private', 3200, 'Twin-sharing air-conditioned rooms'),
  ('Private Suites', 'PVT', '3rd Floor', 'Private', 5800, 'Single occupancy private rooms'),
  ('Intensive Care Unit', 'ICU', '4th Floor', 'ICU', 9500, 'High-dependency cardiac and ventilator ICU')
on conflict (code) do nothing;

insert into public.hospital_settings (key, value) values
  ('hospital_name', 'Carewell Hospital'),
  ('hospital_tagline', 'Multi-Speciality Medical Centre'),
  ('address', '24 Civil Lines, Station Road, Lucknow, Uttar Pradesh 226001'),
  ('phone', '+91 522 4018 200'),
  ('email', 'admin@carewell.in'),
  ('gst_number', '09AABCC4321K1Z5'),
  ('default_tax_rate', '0')
on conflict (key) do nothing;
