import type { Appointment, ClinicState, Doctor, Slot } from '../types/clinic';
import { BOOKING_FEE_INR } from '../utils/validation';

export const CLINIC_HERO_IMAGE =
  '/src/assets/images/clinic_interior_hero_1796795562616.jpg';

export const SEED_DOCTORS: Doctor[] = [
  {
    id: 'doc_sarah_jenkins',
    name: 'Dr. Sarah Jenkins',
    specialty: 'Family Medicine',
    credentials: 'MD, FAAFP',
    room: 'Suite 102',
    bio: 'Primary preventive care, annual physicals, acute respiratory visits, and chronic care coordination for adults and teens.',
    avatarUrl: '/src/assets/images/doctor_elena_rostova_1796795550099.jpg',
    active: true,
  },
  {
    id: 'doc_kenji_tanaka',
    name: 'Dr. Kenji Tanaka',
    specialty: 'Cardiology',
    credentials: 'MD, FACC',
    room: 'Suite 204',
    bio: 'Non-invasive cardiovascular consultations, blood pressure management, ECG review, and preventive heart screenings.',
    avatarUrl: '/src/assets/images/doctor_marcus_chen_1796795550164.jpg',
    active: true,
  },
  {
    id: 'doc_alisha_patel',
    name: 'Dr. Alisha Patel',
    specialty: 'Dermatology',
    credentials: 'MD, FAAD',
    room: 'Suite 108',
    bio: 'Clinical skin exams, eczema and acne treatment plans, suspicious mole checks, and dermatologic follow-ups.',
    avatarUrl: '/src/assets/images/doctor_priya_nair_1796795549882.jpg',
    active: true,
  },
  {
    id: 'doc_marcus_williams',
    name: 'Dr. Marcus Williams',
    specialty: 'Pediatrics',
    credentials: 'MD, FAAP',
    room: 'Suite 105',
    bio: 'Well-child developmental checkups, school physicals, pediatric immunizations, and same-week sick visits.',
    avatarUrl: '/src/assets/images/doctor_david_okafor_1796795550298.jpg',
    active: true,
  },
];

function makeIsoOffset(baseDate: Date, dayOffset: number, hour: number, minute: number): string {
  const dt = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + dayOffset,
      hour,
      minute,
      0
    )
  );
  return dt.toISOString().slice(0, 19) + 'Z';
}

export function createSeedSlots(baseDate = new Date()): Slot[] {
  return [
    {
      id: 'slot_jenkins_1',
      doctor_id: 'doc_sarah_jenkins',
      start_at: makeIsoOffset(baseDate, 1, 9, 0),
      end_at: makeIsoOffset(baseDate, 1, 9, 30),
      max_members: 5,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
    {
      id: 'slot_jenkins_2',
      doctor_id: 'doc_sarah_jenkins',
      start_at: makeIsoOffset(baseDate, 1, 10, 0),
      end_at: makeIsoOffset(baseDate, 1, 10, 30),
      max_members: 4,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
    {
      id: 'slot_tanaka_1',
      doctor_id: 'doc_kenji_tanaka',
      start_at: makeIsoOffset(baseDate, 1, 11, 0),
      end_at: makeIsoOffset(baseDate, 1, 11, 45),
      max_members: 3,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
    {
      id: 'slot_patel_1',
      doctor_id: 'doc_alisha_patel',
      start_at: makeIsoOffset(baseDate, 2, 13, 30),
      end_at: makeIsoOffset(baseDate, 2, 14, 0),
      max_members: 5,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
    {
      id: 'slot_williams_1',
      doctor_id: 'doc_marcus_williams',
      start_at: makeIsoOffset(baseDate, 2, 9, 30),
      end_at: makeIsoOffset(baseDate, 2, 10, 0),
      max_members: 4,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
    {
      id: 'slot_tanaka_2',
      doctor_id: 'doc_kenji_tanaka',
      start_at: makeIsoOffset(baseDate, 3, 14, 0),
      end_at: makeIsoOffset(baseDate, 3, 14, 45),
      max_members: 3,
      booked_count: 0,
      is_booked: false,
      published: true,
      last_appointment_id: null,
    },
  ];
}

export function createSeedAppointments(baseDate = new Date()): Appointment[] {
  return [
    {
      id: 'appt_seed_1',
      slot_id: 'slot_jenkins_2',
      patient_id: 'sample_patient_1',
      patient_name: 'Jordan Rivera',
      patient_email: 'jordan.rivera@example.com',
      doctor_id: 'doc_sarah_jenkins',
      status: 'confirmed',
      reason: 'Annual preventive checkup and seasonal allergy review.',
      amount_paid: BOOKING_FEE_INR,
      payment_status: 'paid',
      payment_id: 'PAY-SEED001',
      payment_method: 'upi',
      createdAt: makeIsoOffset(baseDate, 0, 8, 15),
      updatedAt: makeIsoOffset(baseDate, 0, 8, 15),
    },
  ];
}

export function createInitialSeedState(baseDate = new Date()): ClinicState {
  const slots = createSeedSlots(baseDate).map((s) =>
    s.id === 'slot_jenkins_2'
      ? { ...s, booked_count: 1, last_appointment_id: 'appt_seed_1' }
      : s
  );
  return {
    doctors: SEED_DOCTORS.map((d) => ({ ...d })),
    slots,
    appointments: createSeedAppointments(baseDate),
  };
}
