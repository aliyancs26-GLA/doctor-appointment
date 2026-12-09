import type {
  Appointment,
  ClinicState,
  Doctor,
  PaymentMethod,
  Slot,
  UserRole,
} from '../types/clinic';
import {
  BOOKING_FEE_INR,
  validateAppointmentInput,
  validateDoctorInput,
  validateSlotInput,
} from './validation';

export function getSlotBookedCount(slot: Slot): number {
  if (typeof slot.booked_count === 'number' && Number.isFinite(slot.booked_count)) {
    return Math.max(0, Math.floor(slot.booked_count));
  }
  return slot.is_booked ? 1 : 0;
}

export function getSlotMaxMembers(slot: Slot): number {
  if (typeof slot.max_members === 'number' && Number.isFinite(slot.max_members) && slot.max_members >= 1) {
    return Math.floor(slot.max_members);
  }
  return 1;
}

export function getSlotRemainingSpots(slot: Slot): number {
  return Math.max(0, getSlotMaxMembers(slot) - getSlotBookedCount(slot));
}

export function isSlotFull(slot: Slot): boolean {
  return getSlotRemainingSpots(slot) === 0;
}

export function hasPatientConfirmedBooking(
  appointments: Appointment[],
  slotId: string,
  patientId?: string | null
): boolean {
  if (!patientId) return false;
  return appointments.some(
    (a) =>
      a.slot_id === slotId &&
      a.patient_id === patientId &&
      a.status === 'confirmed'
  );
}

export function filterDoctors(
  doctors: Doctor[],
  searchQuery: string,
  specialtyFilter: string
): Doctor[] {
  const q = searchQuery.trim().toLowerCase();
  return doctors.filter((doc) => {
    if (!doc.active) return false;
    if (specialtyFilter !== 'All' && doc.specialty !== specialtyFilter) {
      return false;
    }
    if (!q) return true;
    return (
      doc.name.toLowerCase().includes(q) ||
      doc.specialty.toLowerCase().includes(q) ||
      (doc.bio ?? '').toLowerCase().includes(q)
    );
  });
}

export function getDistinctSpecialties(doctors: Doctor[]): string[] {
  const set = new Set<string>();
  for (const doc of doctors) {
    if (doc.active) {
      set.add(doc.specialty);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterSlots(
  slots: Slot[],
  doctors: Doctor[],
  options: {
    doctorId?: string;
    specialty?: string;
    dateKey?: string;
    includeFull?: boolean;
  }
): Slot[] {
  const doctorMap = new Map(doctors.map((d) => [d.id, d]));

  return slots
    .filter((slot) => {
      if (!slot.published) return false;
      if (!options.includeFull && isSlotFull(slot)) return false;
      if (options.doctorId && options.doctorId !== 'all' && slot.doctor_id !== options.doctorId) {
        return false;
      }
      if (options.specialty && options.specialty !== 'All') {
        const doc = doctorMap.get(slot.doctor_id);
        if (!doc || doc.specialty !== options.specialty) return false;
      }
      if (options.dateKey && options.dateKey !== 'all') {
        if (slot.start_at.slice(0, 10) !== options.dateKey) return false;
      }
      return true;
    })
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
}

export function createSanitizedId(prefix: string, seedText: string): string {
  const slug = seedText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${slug || 'item'}_${rand}`;
}

export function generateDemoPaymentId(): string {
  const part = Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(6, '7');
  return `PAY-${part}`;
}

export function calculateClinicTotals(appointments: Appointment[]): {
  confirmedCount: number;
  cancelledCount: number;
  totalCollectedInr: number;
  totalRefundedInr: number;
} {
  let confirmedCount = 0;
  let cancelledCount = 0;
  let totalCollectedInr = 0;
  let totalRefundedInr = 0;

  for (const appt of appointments) {
    const amount = typeof appt.amount_paid === 'number' ? appt.amount_paid : BOOKING_FEE_INR;
    if (appt.status === 'confirmed') {
      confirmedCount += 1;
    } else {
      cancelledCount += 1;
    }

    if (appt.payment_status === 'paid') {
      totalCollectedInr += amount;
    } else if (appt.payment_status === 'refunded') {
      totalRefundedInr += amount;
    }
  }

  return {
    confirmedCount,
    cancelledCount,
    totalCollectedInr,
    totalRefundedInr,
  };
}

export function bookSlotInState(
  state: ClinicState,
  params: {
    slotId: string;
    patientId: string;
    patientName: string;
    patientEmail: string;
    reason: string;
    paymentMethod?: PaymentMethod;
    paymentRef?: string;
    paymentId?: string;
    appointmentId?: string;
    nowIso?: string;
  }
): { state: ClinicState; appointment: Appointment } {
  const paymentMethod = params.paymentMethod ?? 'upi';
  const validation = validateAppointmentInput({
    slot_id: params.slotId,
    reason: params.reason,
    patient_name: params.patientName,
    patient_email: params.patientEmail,
    payment_method: paymentMethod,
    upi_or_card_ref: params.paymentRef,
  });

  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] ?? 'Invalid booking details.';
    throw new Error(firstMsg);
  }

  const slot = state.slots.find((s) => s.id === params.slotId);
  if (!slot) {
    throw new Error('Selected slot does not exist.');
  }
  if (!slot.published) {
    throw new Error('Selected slot is no longer published.');
  }
  if (isSlotFull(slot)) {
    throw new Error('This slot is full. Please choose another available time.');
  }
  if (hasPatientConfirmedBooking(state.appointments, slot.id, params.patientId)) {
    throw new Error('You already have a confirmed appointment for this slot.');
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const appointmentId =
    params.appointmentId ?? createSanitizedId('appt', params.slotId);
  const paymentId = params.paymentId ?? generateDemoPaymentId();

  const appointment: Appointment = {
    id: appointmentId,
    slot_id: slot.id,
    patient_id: params.patientId,
    patient_name: params.patientName.trim(),
    patient_email: params.patientEmail.trim(),
    doctor_id: slot.doctor_id,
    status: 'confirmed',
    reason: params.reason.trim(),
    amount_paid: BOOKING_FEE_INR,
    payment_status: 'paid',
    payment_id: paymentId,
    payment_method: paymentMethod,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextBookedCount = getSlotBookedCount(slot) + 1;
  const maxMembers = getSlotMaxMembers(slot);
  const nextSlots = state.slots.map((s) =>
    s.id === slot.id
      ? {
          ...s,
          booked_count: nextBookedCount,
          is_booked: nextBookedCount >= maxMembers,
          last_appointment_id: appointmentId,
          updatedAt: nowIso,
        }
      : s
  );

  return {
    appointment,
    state: {
      ...state,
      slots: nextSlots,
      appointments: [appointment, ...state.appointments],
    },
  };
}

export function cancelAppointmentInState(
  state: ClinicState,
  params: {
    appointmentId: string;
    actorRole: UserRole;
    actorId: string;
    nowIso?: string;
  }
): { state: ClinicState; appointment: Appointment } {
  const target = state.appointments.find((a) => a.id === params.appointmentId);
  if (!target) {
    throw new Error('Appointment record not found.');
  }

  if (params.actorRole !== 'staff' && target.patient_id !== params.actorId) {
    throw new Error('Permission denied: you can only cancel your own appointments.');
  }

  if (target.status === 'cancelled') {
    throw new Error('This appointment is already cancelled.');
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const updatedAppointment: Appointment = {
    ...target,
    status: 'cancelled',
    payment_status: 'refunded',
    updatedAt: nowIso,
  };

  const nextAppointments = state.appointments.map((a) =>
    a.id === target.id ? updatedAppointment : a
  );

  const nextSlots = state.slots.map((s) => {
    if (s.id !== target.slot_id) return s;
    const nextBookedCount = Math.max(0, getSlotBookedCount(s) - 1);
    const maxMembers = getSlotMaxMembers(s);
    return {
      ...s,
      booked_count: nextBookedCount,
      is_booked: nextBookedCount >= maxMembers,
      last_appointment_id: target.id,
      updatedAt: nowIso,
    };
  });

  return {
    appointment: updatedAppointment,
    state: {
      ...state,
      slots: nextSlots,
      appointments: nextAppointments,
    },
  };
}

export function createDoctorInState(
  state: ClinicState,
  input: {
    name: string;
    specialty: string;
    credentials?: string;
    room?: string;
    bio?: string;
  },
  actorRole: UserRole
): { state: ClinicState; doctor: Doctor } {
  if (actorRole !== 'staff') {
    throw new Error('Permission denied: only Reception staff can add clinic doctors.');
  }

  const validation = validateDoctorInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] ?? 'Invalid doctor input.';
    throw new Error(firstMsg);
  }

  const doctor: Doctor = {
    id: createSanitizedId('doc', input.name),
    name: input.name.trim(),
    specialty: input.specialty.trim(),
    credentials: (input.credentials ?? '').trim() || 'MD',
    room: (input.room ?? '').trim() || 'Clinic Suite',
    bio: (input.bio ?? '').trim(),
    active: true,
  };

  return {
    doctor,
    state: {
      ...state,
      doctors: [...state.doctors, doctor],
    },
  };
}

export function createSlotInState(
  state: ClinicState,
  input: {
    doctor_id: string;
    start_at: string;
    end_at: string;
    max_members: number;
  },
  actorRole: UserRole
): { state: ClinicState; slot: Slot } {
  if (actorRole !== 'staff') {
    throw new Error('Permission denied: only Reception staff can publish slots.');
  }

  const doctorExists = state.doctors.some((d) => d.id === input.doctor_id && d.active);
  if (!doctorExists) {
    throw new Error('Selected doctor does not exist or is inactive.');
  }

  const validation = validateSlotInput(input, state.slots);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] ?? 'Invalid slot details.';
    throw new Error(firstMsg);
  }

  const slot: Slot = {
    id: createSanitizedId('slot', input.doctor_id),
    doctor_id: input.doctor_id,
    start_at: input.start_at,
    end_at: input.end_at,
    max_members: Math.floor(input.max_members),
    booked_count: 0,
    is_booked: false,
    published: true,
    last_appointment_id: null,
  };

  return {
    slot,
    state: {
      ...state,
      slots: [...state.slots, slot],
    },
  };
}

export function deleteSlotInState(
  state: ClinicState,
  slotId: string,
  actorRole: UserRole
): ClinicState {
  if (actorRole !== 'staff') {
    throw new Error('Permission denied: only Reception staff can remove slots.');
  }
  const target = state.slots.find((s) => s.id === slotId);
  if (!target) {
    throw new Error('Slot not found.');
  }
  if (getSlotBookedCount(target) > 0 || target.is_booked) {
    throw new Error('Cannot delete a slot that has confirmed bookings. Cancel them first.');
  }
  return {
    ...state,
    slots: state.slots.filter((s) => s.id !== slotId),
  };
}

export function formatDateHeading(isoDatetime: string): string {
  const datePart = isoDatetime.slice(0, 10);
  const [year, month, day] = datePart.split('-').map(Number);
  const dt = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatTimeRange(startIso: string, endIso: string): string {
  const fmt = (iso: string) => {
    const hhmm = iso.slice(11, 16);
    const [hStr, mStr] = hhmm.split(':');
    const h = Number(hStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(hour12).padStart(2, '0')}:${mStr} ${suffix}`;
  };
  return `${fmt(startIso)} – ${fmt(endIso)}`;
}

export function formatDurationMinutes(startIso: string, endIso: string): number {
  const diffMs = Date.parse(endIso) - Date.parse(startIso);
  return Math.max(0, Math.round(diffMs / 60000));
}
