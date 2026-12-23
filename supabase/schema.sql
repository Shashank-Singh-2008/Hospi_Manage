-- Carewell Hospital Management System
-- PostgreSQL / Supabase Production Schema
-- Run this in your Supabase SQL Editor or via psql.

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  role text not null check (role in ('admin', 'doctor', 'receptionist', 'billing')),
  department text,
  phone text,
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.departments (
  id bigserial primary key,
  name text not null unique,
  code text not null unique,
  floor text not null,
  description text,
  active boolean not null default true
);

create table if not exists public.doctors (
  id bigserial primary key,
  code text not null unique,
  user_id uuid references public.users(id) on delete set null,
  name text not null,
  department_id bigint not null references public.departments(id) on delete restrict,
  specialization text not null,
  phone text not null,
  email text not null unique,
  consultation_fee numeric(10, 2) not null default 500,
  available_days text not null default 'Mon - Sat',
  status text not null default 'Active' check (status in ('Active', 'On Leave', 'Inactive')),
  created_at timestamptz not null default now()
);

create table if not exists public.patients (
  id bigserial primary key,
  patient_code text not null unique,
  full_name text not null,
  dob date not null,
  gender text not null check (gender in ('Male', 'Female', 'Other')),
  blood_group text not null check (blood_group in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  phone text not null,
  email text,
  address text not null,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  registration_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patients_phone on public.patients(phone);
create index if not exists idx_patients_reg_date on public.patients(registration_date);

create table if not exists public.wards (
  id bigserial primary key,
  name text not null unique,
  code text not null unique,
  floor text not null,
  ward_type text not null,
  daily_rate numeric(10, 2) not null default 1500,
  description text
);

create table if not exists public.rooms (
  id bigserial primary key,
  ward_id bigint not null references public.wards(id) on delete cascade,
  room_number text not null unique,
  room_type text not null,
  floor text not null,
  capacity int not null default 1
);

create table if not exists public.beds (
  id bigserial primary key,
  room_id bigint not null references public.rooms(id) on delete cascade,
  ward_id bigint not null references public.wards(id) on delete cascade,
  bed_number text not null unique,
  bed_type text not null,
  daily_rate numeric(10, 2) not null default 1500,
  status text not null default 'Available' check (status in ('Available', 'Occupied', 'Maintenance')),
  current_admission_id bigint,
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id bigserial primary key,
  appointment_code text not null unique,
  patient_id bigint not null references public.patients(id) on delete cascade,
  doctor_id bigint not null references public.doctors(id) on delete restrict,
  department_id bigint not null references public.departments(id) on delete restrict,
  appointment_date date not null,
  slot_time text not null,
  appointment_type text not null default 'New Consultation',
  reason text not null,
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'No-show')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prevent double-booking for active appointments
create unique index if not exists idx_appointments_no_double_book
  on public.appointments(doctor_id, appointment_date, slot_time)
  where status not in ('Cancelled', 'No-show');

create table if not exists public.admissions (
  id bigserial primary key,
  admission_code text not null unique,
  patient_id bigint not null references public.patients(id) on delete cascade,
  doctor_id bigint not null references public.doctors(id) on delete restrict,
  department_id bigint not null references public.departments(id) on delete restrict,
  ward_id bigint not null references public.wards(id) on delete restrict,
  room_id bigint not null references public.rooms(id) on delete restrict,
  bed_id bigint not null references public.beds(id) on delete restrict,
  admission_date date not null,
  expected_discharge_date date,
  actual_discharge_date date,
  admission_type text not null default 'Elective' check (admission_type in ('Emergency', 'Elective', 'Observation', 'Transfer')),
  diagnosis text not null,
  discharge_notes text,
  status text not null default 'Admitted' check (status in ('Admitted', 'Discharged')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bills (
  id bigserial primary key,
  invoice_number text not null unique,
  patient_id bigint not null references public.patients(id) on delete cascade,
  admission_id bigint references public.admissions(id) on delete set null,
  bill_date date not null default current_date,
  due_date date,
  consultation_charges numeric(12, 2) not null default 0,
  room_charges numeric(12, 2) not null default 0,
  medication_charges numeric(12, 2) not null default 0,
  lab_charges numeric(12, 2) not null default 0,
  other_charges numeric(12, 2) not null default 0,
  subtotal numeric(12, 2) not null default 0,
  discount numeric(12, 2) not null default 0,
  tax_rate numeric(5, 2) not null default 0,
  tax_amount numeric(12, 2) not null default 0,
  total_amount numeric(12, 2) not null default 0,
  amount_paid numeric(12, 2) not null default 0,
  balance_amount numeric(12, 2) not null default 0,
  status text not null default 'Unpaid' check (status in ('Unpaid', 'Partially Paid', 'Paid')),
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bill_items (
  id bigserial primary key,
  bill_id bigint not null references public.bills(id) on delete cascade,
  category text not null,
  description text not null,
  quantity numeric(10, 2) not null default 1,
  unit_price numeric(12, 2) not null default 0,
  amount numeric(12, 2) not null default 0
);

create table if not exists public.payments (
  id bigserial primary key,
  payment_code text not null unique,
  bill_id bigint not null references public.bills(id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('Cash', 'UPI', 'Card', 'Bank Transfer')),
  payment_date date not null default current_date,
  reference_number text,
  notes text,
  recorded_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.hospital_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id bigserial primary key,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  description text not null,
  actor_name text,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (configure policies based on Supabase Auth roles)
alter table public.patients enable row level security;
alter table public.appointments enable row level security;
alter table public.admissions enable row level security;
alter table public.bills enable row level security;
alter table public.payments enable row level security;
