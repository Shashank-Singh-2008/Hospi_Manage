export type UserRole = "admin" | "doctor" | "receptionist" | "billing";

export type Gender = "Male" | "Female" | "Other";
export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
export type BedStatus = "Available" | "Occupied" | "Maintenance";
export type AppointmentStatus =
  | "Scheduled"
  | "Confirmed"
  | "Completed"
  | "Cancelled"
  | "No-show";
export type AppointmentType =
  | "New Consultation"
  | "Follow-up"
  | "Emergency"
  | "Procedure"
  | "Health Checkup";
export type AdmissionType = "Emergency" | "Elective" | "Observation" | "Transfer";
export type AdmissionStatus = "Admitted" | "Discharged";
export type PaymentStatus = "Unpaid" | "Partially Paid" | "Paid";
export type PaymentMethod = "Cash" | "UPI" | "Card" | "Bank Transfer";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  department: string | null;
  phone: string | null;
}

export interface UserRecord extends SessionUser {
  active: number;
  created_at: string;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  floor: string;
  description: string | null;
  active: number;
  doctor_count?: number;
}

export interface Doctor {
  id: number;
  code: string;
  user_id: number | null;
  name: string;
  department_id: number;
  department_name?: string;
  specialization: string;
  phone: string;
  email: string;
  consultation_fee: number;
  available_days: string;
  status: "Active" | "On Leave" | "Inactive";
  created_at: string;
}

export interface Patient {
  id: number;
  patient_code: string;
  full_name: string;
  dob: string;
  gender: Gender;
  blood_group: BloodGroup;
  phone: string;
  email: string | null;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  registration_date: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Ward {
  id: number;
  name: string;
  code: string;
  floor: string;
  ward_type: string;
  daily_rate: number;
  description: string | null;
  total_beds?: number;
  occupied_beds?: number;
  available_beds?: number;
  maintenance_beds?: number;
}

export interface Room {
  id: number;
  ward_id: number;
  room_number: string;
  room_type: string;
  floor: string;
  capacity: number;
}

export interface Bed {
  id: number;
  room_id: number;
  ward_id: number;
  bed_number: string;
  bed_type: string;
  daily_rate: number;
  status: BedStatus;
  current_admission_id: number | null;
  updated_at: string;
  ward_name?: string;
  ward_code?: string;
  room_number?: string;
  room_type?: string;
  patient_id?: number | null;
  patient_name?: string | null;
  patient_code?: string | null;
  admission_code?: string | null;
  admission_date?: string | null;
  doctor_name?: string | null;
  diagnosis?: string | null;
}

export interface Appointment {
  id: number;
  appointment_code: string;
  patient_id: number;
  doctor_id: number;
  department_id: number;
  appointment_date: string;
  slot_time: string;
  appointment_type: AppointmentType;
  reason: string;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  patient_name?: string;
  patient_code?: string;
  patient_phone?: string;
  doctor_name?: string;
  doctor_specialization?: string;
  department_name?: string;
}

export interface Admission {
  id: number;
  admission_code: string;
  patient_id: number;
  doctor_id: number;
  department_id: number;
  ward_id: number;
  room_id: number;
  bed_id: number;
  admission_date: string;
  expected_discharge_date: string | null;
  actual_discharge_date: string | null;
  admission_type: AdmissionType;
  diagnosis: string;
  discharge_notes: string | null;
  status: AdmissionStatus;
  created_at: string;
  updated_at: string;
  patient_name?: string;
  patient_code?: string;
  patient_phone?: string;
  patient_gender?: string;
  patient_blood_group?: string;
  doctor_name?: string;
  department_name?: string;
  ward_name?: string;
  room_number?: string;
  bed_number?: string;
  bed_daily_rate?: number;
}

export interface BillItem {
  id?: number;
  bill_id?: number;
  category: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface Payment {
  id: number;
  payment_code: string;
  bill_id: number;
  amount: number;
  payment_method: PaymentMethod;
  payment_date: string;
  reference_number: string | null;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
}

export interface Bill {
  id: number;
  invoice_number: string;
  patient_id: number;
  admission_id: number | null;
  bill_date: string;
  due_date: string | null;
  consultation_charges: number;
  room_charges: number;
  medication_charges: number;
  lab_charges: number;
  other_charges: number;
  subtotal: number;
  discount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_amount: number;
  status: PaymentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  patient_name?: string;
  patient_code?: string;
  patient_phone?: string;
  patient_address?: string;
  patient_email?: string | null;
  admission_code?: string | null;
  items?: BillItem[];
  payments?: Payment[];
}

export interface ActivityLog {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  description: string;
  actor_name: string | null;
  created_at: string;
}

export interface HospitalSettings {
  hospital_name: string;
  hospital_tagline: string;
  address: string;
  phone: string;
  email: string;
  gst_number: string;
  default_tax_rate: string;
  registration_prefix: string;
  shift_handover_note: string;
}

export interface DashboardData {
  stats: {
    totalPatients: number;
    totalDoctors: number;
    activeDoctors: number;
    todayAppointments: number;
    pendingTodayAppointments: number;
    admittedPatients: number;
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    pendingPaymentsAmount: number;
    pendingBillsCount: number;
    todayRevenue: number;
    monthRevenue: number;
  };
  todayAppointmentsList: Appointment[];
  recentPatients: Patient[];
  wards: Ward[];
  revenueSeries: { date: string; label: string; revenue: number; billed: number }[];
  recentActivity: ActivityLog[];
}
