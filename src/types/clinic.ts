export type AppointmentStatus = 'confirmed' | 'cancelled';

export type PaymentStatus = 'paid' | 'refunded';

export type PaymentMethod = 'upi' | 'card';

export type UserRole = 'patient' | 'staff';

export type PageKey =
  | 'find-doctor'
  | 'available-slots'
  | 'my-appointments'
  | 'clinic-console';

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  credentials?: string;
  room?: string;
  bio?: string;
  avatarUrl?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Slot {
  id: string;
  doctor_id: string;
  start_at: string;
  end_at: string;
  max_members: number;
  booked_count: number;
  is_booked: boolean;
  published: boolean;
  last_appointment_id?: string | null;
  active_appointment_id?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Appointment {
  id: string;
  slot_id: string;
  patient_id: string;
  patient_name?: string;
  patient_email?: string;
  doctor_id?: string;
  status: AppointmentStatus;
  reason: string;
  amount_paid: number;
  payment_status: PaymentStatus;
  payment_id: string;
  payment_method?: PaymentMethod;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffMember {
  uid: string;
  email: string;
  name: string;
  addedBy: string;
  createdAt?: unknown;
}

export interface ClinicState {
  doctors: Doctor[];
  slots: Slot[];
  appointments: Appointment[];
}

export interface TriageSuggestion {
  recommendedSpecialty: string;
  suggestedDoctorId: string;
  urgencyNote: string;
  formattedReason: string;
  prepChecklist: string[];
  disclaimer: string;
  source: 'gemini-api';
  model: string;
}
