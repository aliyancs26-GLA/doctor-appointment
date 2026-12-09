import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seedData';
import {
  bookSlotInState,
  calculateClinicTotals,
  cancelAppointmentInState,
  createDoctorInState,
  createSlotInState,
  deleteSlotInState,
  filterDoctors,
  filterSlots,
  formatDurationMinutes,
  formatTimeRange,
  getSlotBookedCount,
  getSlotRemainingSpots,
  hasPatientConfirmedBooking,
  isSlotFull,
} from './clinicRules';
import {
  BOOKING_FEE_INR,
  validateAppointmentInput,
  validateDoctorInput,
  validateSlotInput,
  validateStaffInput,
} from './validation';

const FIXED_DATE = new Date('2026-12-10T08:00:00Z');

test('seed data provides doctors, multi-capacity open slots, and paid initial appointment', () => {
  const state = createInitialSeedState(FIXED_DATE);
  assert.equal(state.doctors.length, 4);
  assert.equal(state.slots.length, 6);
  assert.equal(state.appointments.length, 1);
  assert.equal(state.appointments[0].amount_paid, 300);
  assert.equal(state.appointments[0].payment_status, 'paid');

  // slot_jenkins_2 has max_members=4 and booked_count=1 -> still visible with 3 remaining spots
  const jenkins2 = state.slots.find((s) => s.id === 'slot_jenkins_2');
  assert.ok(jenkins2);
  assert.equal(jenkins2.max_members, 4);
  assert.equal(getSlotBookedCount(jenkins2), 1);
  assert.equal(getSlotRemainingSpots(jenkins2), 3);
  assert.equal(isSlotFull(jenkins2), false);

  const openSlots = filterSlots(state.slots, state.doctors, { includeFull: false });
  assert.equal(openSlots.length, 6);
});

test('filterDoctors narrows by specialty and search text', () => {
  const state = createInitialSeedState(FIXED_DATE);
  const cardio = filterDoctors(state.doctors, '', 'Cardiology');
  assert.equal(cardio.length, 1);
  assert.equal(cardio[0].name, 'Dr. Kenji Tanaka');

  const search = filterDoctors(state.doctors, 'eczema', 'All');
  assert.equal(search.length, 1);
  assert.equal(search[0].specialty, 'Dermatology');
});

test('multi-member slot stays bookable until max_members reached, blocks duplicate patient booking, and refunds on cancel', () => {
  let state = createInitialSeedState(FIXED_DATE);

  // slot_tanaka_1 has max_members = 3
  const r1 = bookSlotInState(state, {
    slotId: 'slot_tanaka_1',
    patientId: 'patient_1',
    patientName: 'Maya Lin',
    patientEmail: 'maya@example.com',
    reason: 'Routine ECG and blood pressure check.',
    paymentMethod: 'upi',
    paymentRef: 'maya@upi',
    nowIso: '2026-12-10T09:00:00Z',
  });
  state = r1.state;
  assert.equal(r1.appointment.amount_paid, BOOKING_FEE_INR);
  assert.equal(r1.appointment.payment_status, 'paid');
  assert.ok(r1.appointment.payment_id.startsWith('PAY-'));

  let slot = state.slots.find((s) => s.id === 'slot_tanaka_1')!;
  assert.equal(getSlotBookedCount(slot), 1);
  assert.equal(getSlotRemainingSpots(slot), 2);
  assert.equal(isSlotFull(slot), false);
  assert.equal(hasPatientConfirmedBooking(state.appointments, 'slot_tanaka_1', 'patient_1'), true);

  // Same patient cannot book the exact same slot twice while confirmed
  assert.throws(
    () =>
      bookSlotInState(state, {
        slotId: 'slot_tanaka_1',
        patientId: 'patient_1',
        patientName: 'Maya Lin',
        patientEmail: 'maya@example.com',
        reason: 'Duplicate booking attempt for same slot.',
        paymentMethod: 'upi',
        paymentRef: 'maya@upi',
      }),
    /already have a confirmed appointment/
  );

  // Patient 2 and Patient 3 book remaining spots (2/3, then 3/3 full)
  state = bookSlotInState(state, {
    slotId: 'slot_tanaka_1',
    patientId: 'patient_2',
    patientName: 'Alex Kim',
    patientEmail: 'alex@example.com',
    reason: 'Chest tightness evaluation after exercise.',
    paymentMethod: 'card',
    paymentRef: '4242',
  }).state;

  state = bookSlotInState(state, {
    slotId: 'slot_tanaka_1',
    patientId: 'patient_3',
    patientName: 'Priya Sharma',
    patientEmail: 'priya@example.com',
    reason: 'Annual preventive heart consultation.',
    paymentMethod: 'upi',
    paymentRef: 'priya@okicici',
  }).state;

  slot = state.slots.find((s) => s.id === 'slot_tanaka_1')!;
  assert.equal(getSlotBookedCount(slot), 3);
  assert.equal(getSlotRemainingSpots(slot), 0);
  assert.equal(isSlotFull(slot), true);

  // Hidden when includeFull is false
  const openOnly = filterSlots(state.slots, state.doctors, { includeFull: false });
  assert.equal(openOnly.some((s) => s.id === 'slot_tanaka_1'), false);

  // Patient 4 blocked when full
  assert.throws(
    () =>
      bookSlotInState(state, {
        slotId: 'slot_tanaka_1',
        patientId: 'patient_4',
        patientName: 'Sam Patel',
        patientEmail: 'sam@example.com',
        reason: 'Follow-up heart rate screening.',
        paymentMethod: 'upi',
        paymentRef: 'sam@upi',
      }),
    /slot is full/
  );

  // Cancel patient_1's appointment -> refunds ₹300 and opens 1 spot (2/3 booked, 1 remaining)
  const cancelled = cancelAppointmentInState(state, {
    appointmentId: r1.appointment.id,
    actorRole: 'patient',
    actorId: 'patient_1',
    nowIso: '2026-12-10T10:00:00Z',
  });
  state = cancelled.state;
  assert.equal(cancelled.appointment.status, 'cancelled');
  assert.equal(cancelled.appointment.payment_status, 'refunded');

  slot = state.slots.find((s) => s.id === 'slot_tanaka_1')!;
  assert.equal(getSlotBookedCount(slot), 2);
  assert.equal(getSlotRemainingSpots(slot), 1);
  assert.equal(isSlotFull(slot), false);

  // Now patient_4 can take the freed spot!
  state = bookSlotInState(state, {
    slotId: 'slot_tanaka_1',
    patientId: 'patient_4',
    patientName: 'Sam Patel',
    patientEmail: 'sam@example.com',
    reason: 'Follow-up heart rate screening.',
    paymentMethod: 'upi',
    paymentRef: 'sam@upi',
  }).state;

  const totals = calculateClinicTotals(state.appointments);
  assert.equal(totals.confirmedCount, 4); // 1 seed + 3 active in tanaka_1
  assert.equal(totals.cancelledCount, 1);
  assert.equal(totals.totalCollectedInr, 1200);
  assert.equal(totals.totalRefundedInr, 300);
});

test('cancelAppointmentInState enforces ownership and terminal lock', () => {
  const state = createInitialSeedState(FIXED_DATE);

  assert.throws(
    () =>
      cancelAppointmentInState(state, {
        appointmentId: 'appt_seed_1',
        actorRole: 'patient',
        actorId: 'other_patient',
      }),
    /Permission denied/
  );

  const cancelled = cancelAppointmentInState(state, {
    appointmentId: 'appt_seed_1',
    actorRole: 'staff',
    actorId: 'staff_1',
  });
  assert.equal(cancelled.appointment.payment_status, 'refunded');

  assert.throws(
    () =>
      cancelAppointmentInState(cancelled.state, {
        appointmentId: 'appt_seed_1',
        actorRole: 'staff',
        actorId: 'staff_1',
      }),
    /already cancelled/
  );
});

test('RBAC separates Clinic patients from Reception staff for doctors and max_members slots', () => {
  const state = createInitialSeedState(FIXED_DATE);

  assert.throws(
    () =>
      createDoctorInState(
        state,
        { name: 'Dr. Eva Torres', specialty: 'Neurology' },
        'patient'
      ),
    /Permission denied/
  );

  const { state: withDoctor, doctor } = createDoctorInState(
    state,
    { name: 'Dr. Eva Torres', specialty: 'Neurology', room: 'Suite 301' },
    'staff'
  );
  assert.equal(withDoctor.doctors.length, 5);

  assert.throws(
    () =>
      createSlotInState(
        withDoctor,
        {
          doctor_id: doctor.id,
          start_at: '2026-12-15T10:00:00Z',
          end_at: '2026-12-15T10:30:00Z',
          max_members: 4,
        },
        'patient'
      ),
    /Permission denied/
  );

  const { state: withSlot, slot } = createSlotInState(
    withDoctor,
    {
      doctor_id: doctor.id,
      start_at: '2026-12-15T10:00:00Z',
      end_at: '2026-12-15T10:30:00Z',
      max_members: 6,
    },
    'staff'
  );
  assert.equal(withSlot.slots.length, 7);
  assert.equal(slot.max_members, 6);
  assert.equal(slot.booked_count, 0);

  // Cannot delete slot with confirmed bookings
  assert.throws(
    () => deleteSlotInState(withSlot, 'slot_jenkins_2', 'staff'),
    /Cannot delete a slot/
  );

  // Can delete open slot with 0 bookings
  const afterDelete = deleteSlotInState(withSlot, slot.id, 'staff');
  assert.equal(afterDelete.slots.length, 6);
});

test('validation helpers enforce max_members >= 1, payment ref, and time ordering', () => {
  const badReason = validateAppointmentInput({
    slot_id: 'slot_jenkins_1',
    reason: 'hi',
    patient_name: 'A',
    payment_method: 'upi',
    upi_or_card_ref: 'bad',
  });
  assert.equal(badReason.valid, false);
  assert.ok(badReason.errors.reason);
  assert.ok(badReason.errors.patient_name);
  assert.ok(badReason.errors.payment_ref);

  const badDoc = validateDoctorInput({ name: 'X', specialty: '' });
  assert.equal(badDoc.valid, false);

  const badSlot = validateSlotInput({
    doctor_id: 'doc_sarah_jenkins',
    start_at: '2026-12-15T11:00:00Z',
    end_at: '2026-12-15T10:00:00Z',
    max_members: 0,
  });
  assert.equal(badSlot.valid, false);
  assert.ok(badSlot.errors.max_members);
  assert.ok(badSlot.errors.end_at);

  assert.equal(
    formatTimeRange('2026-12-15T09:00:00Z', '2026-12-15T09:30:00Z'),
    '09:00 AM – 09:30 AM'
  );
  assert.equal(
    formatDurationMinutes('2026-12-15T09:00:00Z', '2026-12-15T09:45:00Z'),
    45
  );
});

test('validateStaffInput rejects invalid UIDs containing @ or spaces and accepts Firebase Auth UIDs', () => {
  const invalidUid = validateStaffInput({
    uid: 'Sergey@123',
    email: 'sergey@clinic.org',
    name: 'Sergey',
  });
  assert.equal(invalidUid.valid, false);
  assert.ok(invalidUid.errors.uid);

  const validStaff = validateStaffInput({
    uid: '9avQmj8EWxVT23TLdT5dvyqJmTn1',
    email: 'reception@clinic.org',
    name: 'Priya Nair',
  });
  assert.equal(validStaff.valid, true);
});
