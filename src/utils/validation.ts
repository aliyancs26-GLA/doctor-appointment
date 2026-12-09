import type { PaymentMethod, Slot } from '../types/clinic';

export const BOOKING_FEE_INR = 300;

export const VALIDATION_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LENGTH: 128,
  ISO_DATETIME_PATTERN:
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d{3})?(Z|[+-]\d{2}:\d{2})?$/,
  ISO_DATETIME_MIN_LENGTH: 16,
  ISO_DATETIME_MAX_LENGTH: 40,
  DOCTOR_NAME_MIN: 2,
  DOCTOR_NAME_MAX: 80,
  DOCTOR_SPECIALTY_MIN: 2,
  DOCTOR_SPECIALTY_MAX: 60,
  DOCTOR_CREDENTIALS_MAX: 40,
  DOCTOR_ROOM_MAX: 40,
  DOCTOR_BIO_MAX: 400,
  DOCTOR_AVATAR_MAX: 300,
  SLOT_MAX_MEMBERS_MIN: 1,
  SLOT_MAX_MEMBERS_MAX: 100,
  APPOINTMENT_REASON_MIN: 5,
  APPOINTMENT_REASON_MAX: 500,
  PATIENT_NAME_MIN: 2,
  PATIENT_NAME_MAX: 80,
  PATIENT_EMAIL_MIN: 3,
  PATIENT_EMAIL_MAX: 120,
  PAYMENT_ID_MIN: 4,
  PAYMENT_ID_MAX: 40,
  STAFF_NAME_MIN: 2,
  STAFF_NAME_MAX: 80,
  STAFF_EMAIL_MIN: 3,
  STAFF_EMAIL_MAX: 120,
} as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function isValidEntityId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= VALIDATION_LIMITS.ID_MAX_LENGTH &&
    VALIDATION_LIMITS.ID_PATTERN.test(id)
  );
}

export function isValidIsoDatetime(value: string): boolean {
  if (
    typeof value !== 'string' ||
    value.length < VALIDATION_LIMITS.ISO_DATETIME_MIN_LENGTH ||
    value.length > VALIDATION_LIMITS.ISO_DATETIME_MAX_LENGTH ||
    !VALIDATION_LIMITS.ISO_DATETIME_PATTERN.test(value)
  ) {
    return false;
  }
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
}

export function validateDoctorInput(input: {
  name: string;
  specialty: string;
  credentials?: string;
  room?: string;
  bio?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const specialty = input.specialty.trim();
  const credentials = (input.credentials ?? '').trim();
  const room = (input.room ?? '').trim();
  const bio = (input.bio ?? '').trim();

  if (
    name.length < VALIDATION_LIMITS.DOCTOR_NAME_MIN ||
    name.length > VALIDATION_LIMITS.DOCTOR_NAME_MAX
  ) {
    errors.name = `Doctor name must be ${VALIDATION_LIMITS.DOCTOR_NAME_MIN}–${VALIDATION_LIMITS.DOCTOR_NAME_MAX} characters.`;
  }

  if (
    specialty.length < VALIDATION_LIMITS.DOCTOR_SPECIALTY_MIN ||
    specialty.length > VALIDATION_LIMITS.DOCTOR_SPECIALTY_MAX
  ) {
    errors.specialty = `Specialty must be ${VALIDATION_LIMITS.DOCTOR_SPECIALTY_MIN}–${VALIDATION_LIMITS.DOCTOR_SPECIALTY_MAX} characters.`;
  }

  if (credentials.length > VALIDATION_LIMITS.DOCTOR_CREDENTIALS_MAX) {
    errors.credentials = `Credentials cannot exceed ${VALIDATION_LIMITS.DOCTOR_CREDENTIALS_MAX} characters.`;
  }

  if (room.length > VALIDATION_LIMITS.DOCTOR_ROOM_MAX) {
    errors.room = `Room label cannot exceed ${VALIDATION_LIMITS.DOCTOR_ROOM_MAX} characters.`;
  }

  if (bio.length > VALIDATION_LIMITS.DOCTOR_BIO_MAX) {
    errors.bio = `Bio cannot exceed ${VALIDATION_LIMITS.DOCTOR_BIO_MAX} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateSlotInput(
  input: {
    doctor_id: string;
    start_at: string;
    end_at: string;
    max_members?: number;
  },
  existingSlots: Slot[] = []
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!isValidEntityId(input.doctor_id)) {
    errors.doctor_id = 'Please select a valid clinic physician.';
  }

  if (!isValidIsoDatetime(input.start_at)) {
    errors.start_at = 'Start time must be a valid ISO date-time.';
  }

  if (!isValidIsoDatetime(input.end_at)) {
    errors.end_at = 'End time must be a valid ISO date-time.';
  }

  const maxMembers = input.max_members ?? 1;
  if (
    typeof maxMembers !== 'number' ||
    !Number.isInteger(maxMembers) ||
    maxMembers < VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MIN ||
    maxMembers > VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MAX
  ) {
    errors.max_members = `Max members must be a whole number between ${VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MIN} and ${VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MAX}.`;
  }

  if (!errors.start_at && !errors.end_at) {
    const startMs = Date.parse(input.start_at);
    const endMs = Date.parse(input.end_at);

    if (endMs <= startMs) {
      errors.end_at = 'End time must be after start time.';
    } else if (endMs - startMs < 10 * 60 * 1000) {
      errors.end_at = 'Slot duration must be at least 10 minutes.';
    } else if (endMs - startMs > 180 * 60 * 1000) {
      errors.end_at = 'Slot duration cannot exceed 3 hours.';
    }

    if (!errors.doctor_id && !errors.end_at) {
      const overlaps = existingSlots.some((slot) => {
        if (slot.doctor_id !== input.doctor_id) return false;
        const slotStart = Date.parse(slot.start_at);
        const slotEnd = Date.parse(slot.end_at);
        return startMs < slotEnd && endMs > slotStart;
      });
      if (overlaps) {
        errors.start_at = 'This time overlaps an existing slot for the selected doctor.';
      }
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateAppointmentInput(input: {
  slot_id: string;
  reason: string;
  patient_name?: string;
  patient_email?: string;
  payment_method?: PaymentMethod;
  upi_or_card_ref?: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const reason = input.reason.trim();

  if (!isValidEntityId(input.slot_id)) {
    errors.slot_id = 'Selected slot identifier is invalid.';
  }

  if (
    reason.length < VALIDATION_LIMITS.APPOINTMENT_REASON_MIN ||
    reason.length > VALIDATION_LIMITS.APPOINTMENT_REASON_MAX
  ) {
    errors.reason = `Reason for visit must be ${VALIDATION_LIMITS.APPOINTMENT_REASON_MIN}–${VALIDATION_LIMITS.APPOINTMENT_REASON_MAX} characters.`;
  }

  if (input.patient_name !== undefined) {
    const patientName = input.patient_name.trim();
    if (
      patientName.length < VALIDATION_LIMITS.PATIENT_NAME_MIN ||
      patientName.length > VALIDATION_LIMITS.PATIENT_NAME_MAX
    ) {
      errors.patient_name = `Patient name must be ${VALIDATION_LIMITS.PATIENT_NAME_MIN}–${VALIDATION_LIMITS.PATIENT_NAME_MAX} characters.`;
    }
  }

  if (input.patient_email !== undefined && input.patient_email.trim().length > 0) {
    const email = input.patient_email.trim();
    if (
      email.length < VALIDATION_LIMITS.PATIENT_EMAIL_MIN ||
      email.length > VALIDATION_LIMITS.PATIENT_EMAIL_MAX ||
      !email.includes('@')
    ) {
      errors.patient_email = 'Please enter a valid email address.';
    }
  }

  if (input.payment_method !== undefined) {
    if (input.payment_method !== 'upi' && input.payment_method !== 'card') {
      errors.payment_method = 'Select UPI or Card to pay the ₹300 booking fee.';
    }
  }

  if (input.upi_or_card_ref !== undefined) {
    const ref = input.upi_or_card_ref.trim();
    if (input.payment_method === 'upi' && (!ref.includes('@') || ref.length < 4)) {
      errors.payment_ref = 'Enter a valid demo UPI ID (e.g., patient@upi).';
    } else if (input.payment_method === 'card' && ref.replace(/\D/g, '').length < 4) {
      errors.payment_ref = 'Enter at least the last 4 digits of a demo card.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateStaffInput(input: {
  uid: string;
  email: string;
  name: string;
}): ValidationResult {
  const errors: Record<string, string> = {};
  const uid = input.uid.trim();
  const email = input.email.trim();
  const name = input.name.trim();

  if (!uid) {
    errors.uid = 'Enter the staff member’s Firebase Auth UID.';
  } else if (!isValidEntityId(uid)) {
    errors.uid =
      "User UID must contain only letters, numbers, '-' or '_' (no '@' or spaces). New staff can also register directly via Clinic Sign In / Sign Up.";
  }

  if (
    email.length < VALIDATION_LIMITS.STAFF_EMAIL_MIN ||
    email.length > VALIDATION_LIMITS.STAFF_EMAIL_MAX ||
    !email.includes('@') ||
    email.startsWith('@') ||
    email.endsWith('@')
  ) {
    errors.email = 'Enter a valid staff email address.';
  }

  if (
    name.length < VALIDATION_LIMITS.STAFF_NAME_MIN ||
    name.length > VALIDATION_LIMITS.STAFF_NAME_MAX
  ) {
    errors.name = `Staff name must be ${VALIDATION_LIMITS.STAFF_NAME_MIN}–${VALIDATION_LIMITS.STAFF_NAME_MAX} characters.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
