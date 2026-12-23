import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid staff email address"),
  password: z.string().min(4, "Password must be at least 4 characters"),
  remember: z.boolean().optional().default(false),
});

export const patientSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date of birth is required (YYYY-MM-DD)"),
  gender: z.enum(["Male", "Female", "Other"]),
  blood_group: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{8,14}$/, "Enter a valid phone number (10 digits)"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().min(4, "Address is required").max(300),
  emergency_contact_name: z.string().trim().min(2, "Emergency contact name is required").max(120),
  emergency_contact_phone: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{8,14}$/, "Enter a valid emergency contact phone"),
  registration_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export const appointmentSchema = z.object({
  patient_id: z.coerce.number().int().positive("Select a patient"),
  department_id: z.coerce.number().int().positive("Select a department"),
  doctor_id: z.coerce.number().int().positive("Select a doctor"),
  appointment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
  slot_time: z.string().regex(/^\d{2}:\d{2}$/, "Select an available time slot"),
  appointment_type: z.enum([
    "New Consultation",
    "Follow-up",
    "Emergency",
    "Procedure",
    "Health Checkup",
  ]),
  reason: z.string().trim().min(3, "Reason for visit is required").max(300),
  status: z
    .enum(["Scheduled", "Confirmed", "Completed", "Cancelled", "No-show"])
    .optional()
    .default("Scheduled"),
  notes: z.string().max(1000).optional().or(z.literal("")),
});

export const appointmentUpdateSchema = z.object({
  appointment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  slot_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  doctor_id: z.coerce.number().int().positive().optional(),
  department_id: z.coerce.number().int().positive().optional(),
  appointment_type: z
    .enum(["New Consultation", "Follow-up", "Emergency", "Procedure", "Health Checkup"])
    .optional(),
  reason: z.string().trim().min(3).max(300).optional(),
  status: z
    .enum(["Scheduled", "Confirmed", "Completed", "Cancelled", "No-show"])
    .optional(),
  notes: z.string().max(1000).optional(),
});

export const admissionSchema = z.object({
  patient_id: z.coerce.number().int().positive("Select a patient"),
  doctor_id: z.coerce.number().int().positive("Select an attending doctor"),
  department_id: z.coerce.number().int().positive("Select a department"),
  ward_id: z.coerce.number().int().positive("Select a ward"),
  bed_id: z.coerce.number().int().positive("Select an available bed"),
  admission_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid admission date required"),
  expected_discharge_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  admission_type: z.enum(["Emergency", "Elective", "Observation", "Transfer"]),
  diagnosis: z.string().trim().min(3, "Diagnosis / reason is required").max(500),
});

export const transferBedSchema = z.object({
  new_bed_id: z.coerce.number().int().positive("Select destination bed"),
  notes: z.string().max(300).optional().or(z.literal("")),
});

export const dischargeSchema = z.object({
  actual_discharge_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  discharge_notes: z.string().max(1000).optional().or(z.literal("")),
});

export const billItemSchema = z.object({
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1, "Description required").max(200),
  quantity: z.coerce.number().positive("Qty must be > 0"),
  unit_price: z.coerce.number().min(0, "Price must be >= 0"),
});

export const billSchema = z.object({
  patient_id: z.coerce.number().int().positive("Select a patient"),
  admission_id: z.coerce.number().int().positive().nullable().optional(),
  bill_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  consultation_charges: z.coerce.number().min(0).default(0),
  room_charges: z.coerce.number().min(0).default(0),
  medication_charges: z.coerce.number().min(0).default(0),
  lab_charges: z.coerce.number().min(0).default(0),
  other_charges: z.coerce.number().min(0).default(0),
  discount: z.coerce.number().min(0).default(0),
  tax_rate: z.coerce.number().min(0).max(50).default(0),
  notes: z.string().max(1000).optional().or(z.literal("")),
  items: z.array(billItemSchema).max(100, "Too many line items").optional(),
  initial_payment: z
    .object({
      amount: z.coerce.number().min(0),
      payment_method: z.enum(["Cash", "UPI", "Card", "Bank Transfer"]),
      reference_number: z.string().max(80).optional().or(z.literal("")),
    })
    .optional(),
});

export const paymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  payment_method: z.enum(["Cash", "UPI", "Card", "Bank Transfer"]),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reference_number: z.string().max(80).optional().or(z.literal("")),
  notes: z.string().max(300).optional().or(z.literal("")),
});

export const staffUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["admin", "doctor", "receptionist", "billing"]),
  department: z.string().max(80).optional().or(z.literal("")),
  phone: z.string().max(20).optional().or(z.literal("")),
});

export const doctorSchema = z.object({
  name: z.string().trim().min(3).max(120),
  department_id: z.coerce.number().int().positive(),
  specialization: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(20),
  email: z.string().trim().email(),
  consultation_fee: z.coerce.number().min(0),
  available_days: z.string().trim().min(2).max(80),
  status: z.enum(["Active", "On Leave", "Inactive"]).optional().default("Active"),
});
