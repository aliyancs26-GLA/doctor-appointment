import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createSeedSlots, SEED_DOCTORS } from '../data/seedData';
import type {
  Appointment,
  ClinicState,
  Doctor,
  PaymentMethod,
  Slot,
  StaffMember,
  UserRole,
} from '../types/clinic';
import {
  createSanitizedId,
  generateDemoPaymentId,
  getSlotBookedCount,
  getSlotMaxMembers,
} from '../utils/clinicRules';
import {
  BOOKING_FEE_INR,
  validateAppointmentInput,
  validateDoctorInput,
  validateSlotInput,
  validateStaffInput,
} from '../utils/validation';
import {
  BOOTSTRAPPED_STAFF_EMAIL,
  db,
  auth,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

export function getPublicShowcaseCatalog(): ClinicState {
  return {
    doctors: SEED_DOCTORS.map((d) => ({ ...d })),
    slots: createSeedSlots(),
    appointments: [],
  };
}

export function normalizeSlotRecord(raw: Partial<Slot> & Record<string, unknown>): Slot {
  const maxMembers =
    typeof raw.max_members === 'number' && Number.isFinite(raw.max_members) && raw.max_members >= 1
      ? Math.floor(raw.max_members)
      : 5;
  const bookedCount =
    typeof raw.booked_count === 'number' && Number.isFinite(raw.booked_count) && raw.booked_count >= 0
      ? Math.floor(raw.booked_count)
      : raw.is_booked
      ? 1
      : 0;
  return {
    id: String(raw.id ?? ''),
    doctor_id: String(raw.doctor_id ?? ''),
    start_at: String(raw.start_at ?? ''),
    end_at: String(raw.end_at ?? ''),
    max_members: maxMembers,
    booked_count: Math.min(bookedCount, maxMembers),
    is_booked: bookedCount >= maxMembers,
    published: raw.published !== false,
    last_appointment_id:
      typeof raw.last_appointment_id === 'string'
        ? raw.last_appointment_id
        : typeof raw.active_appointment_id === 'string'
        ? raw.active_appointment_id
        : null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function normalizeAppointmentRecord(
  raw: Partial<Appointment> & Record<string, unknown>
): Appointment {
  const status = raw.status === 'cancelled' ? 'cancelled' : 'confirmed';
  const paymentStatus =
    raw.payment_status === 'refunded'
      ? 'refunded'
      : raw.payment_status === 'paid'
      ? 'paid'
      : status === 'cancelled'
      ? 'refunded'
      : 'paid';

  return {
    id: String(raw.id ?? ''),
    slot_id: String(raw.slot_id ?? ''),
    patient_id: String(raw.patient_id ?? ''),
    patient_name: typeof raw.patient_name === 'string' ? raw.patient_name : undefined,
    patient_email: typeof raw.patient_email === 'string' ? raw.patient_email : undefined,
    doctor_id: typeof raw.doctor_id === 'string' ? raw.doctor_id : undefined,
    status,
    reason: String(raw.reason ?? ''),
    amount_paid:
      typeof raw.amount_paid === 'number' && raw.amount_paid > 0
        ? raw.amount_paid
        : BOOKING_FEE_INR,
    payment_status: paymentStatus,
    payment_id:
      typeof raw.payment_id === 'string' && raw.payment_id.trim().length >= 4
        ? raw.payment_id
        : 'PAY-RECORD',
    payment_method:
      raw.payment_method === 'card' || raw.payment_method === 'upi'
        ? raw.payment_method
        : undefined,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function formatAuthFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('auth/operation-not-allowed') || lower.includes('admin-restricted-operation')) {
    return 'Email/Password sign-in is not yet enabled in your Firebase project. Open Firebase Console → Authentication → Sign-in method → enable Email/Password, or use Google sign-in below.';
  }
  if (lower.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (lower.includes('auth/invalid-credential') || lower.includes('auth/wrong-password') || lower.includes('auth/user-not-found')) {
    return 'Invalid email or password. Please double-check your credentials or create a new account.';
  }
  if (lower.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (lower.includes('popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.';
  }
  return formatFirestoreFriendlyError(error);
}

export function formatFirestoreFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let detail = raw;
  let path = '';
  let operationType = '';

  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      path?: string | null;
      operationType?: string;
    };
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      detail = parsed.error;
      path = parsed.path ?? '';
      operationType = parsed.operationType ?? '';
    }
  } catch {
    // Plain error message
  }

  const lower = detail.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    if (
      (path.startsWith('doctors') ||
        path.startsWith('slots') ||
        path.startsWith('staff') ||
        path.startsWith('clinic_meta')) &&
      (operationType === 'create' ||
        operationType === 'delete' ||
        operationType === 'write')
    ) {
      return 'Clinic (Reception Staff) authorization is required to manage doctors, slots, or staff permissions.';
    }
    if (path.startsWith('appointments')) {
      return 'Unable to complete booking or cancellation. Make sure you are signed in as a Patient, have not already booked this slot, and the slot still has open spots.';
    }
    return 'Missing or insufficient permissions to complete this clinic action. Please sign out and sign back in.';
  }

  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'This slot or appointment record is no longer available. Please refresh to view the latest schedule.';
  }

  return detail || 'Unable to complete clinic request right now.';
}

export async function resolveUserRoleInFirestore(user: User): Promise<UserRole> {
  if (user.email === BOOTSTRAPPED_STAFF_EMAIL && user.emailVerified) {
    return 'staff';
  }
  const staffPath = `staff/${user.uid}`;
  try {
    const staffSnap = await getDoc(doc(db, 'staff', user.uid));
    if (staffSnap.exists()) {
      return 'staff';
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, staffPath);
  }

  const userPath = `users/${user.uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists() && userSnap.data()?.role === 'staff') {
      return 'staff';
    }
    return 'patient';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function ensureUserProfileInFirestore(
  user: User,
  role: UserRole
): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const safeName = (
        user.displayName?.trim() ||
        user.email?.split('@')[0] ||
        (role === 'staff' ? 'Clinic Staff' : 'Clinic Patient')
      ).slice(0, 80);
      const safeEmail = (
        user.email && user.email.trim().length >= 3
          ? user.email.trim()
          : `${user.uid.slice(0, 12)}@clinic.local`
      ).slice(0, 120);

      if (role === 'staff') {
        const existingStaffSnap = await getDoc(doc(db, 'staff', user.uid));
        const batch = writeBatch(db);
        batch.set(ref, {
          uid: user.uid,
          displayName: safeName,
          email: safeEmail,
          role: 'staff',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (!existingStaffSnap.exists()) {
          batch.set(doc(db, 'staff', user.uid), {
            uid: user.uid,
            email: safeEmail,
            name: safeName.length >= 2 ? safeName : 'Clinic Staff',
            addedBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } else {
        await setDoc(ref, {
          uid: user.uid,
          displayName: safeName,
          email: safeEmail,
          role: 'patient',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function signUpWithEmailRole(params: {
  role: UserRole;
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const trimmedName = params.name.trim();
  const trimmedEmail = params.email.trim();
  if (trimmedName.length < 2) {
    throw new Error('Full name must be at least 2 characters.');
  }
  if (!trimmedEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, params.password);
  await updateProfile(cred.user, { displayName: trimmedName.slice(0, 80) });

  try {
    await ensureUserProfileInFirestore(cred.user, params.role);
  } catch (err) {
    await signOut(auth).catch(() => {});
    throw err;
  }

  return cred.user;
}

export async function signInWithEmailRole(params: {
  expectedRole: UserRole;
  email: string;
  password: string;
}): Promise<User> {
  const cred = await signInWithEmailAndPassword(
    auth,
    params.email.trim(),
    params.password
  );
  const actualRole = await resolveUserRoleInFirestore(cred.user);

  if (params.expectedRole === 'staff' && actualRole !== 'staff') {
    await signOut(auth);
    throw new Error(
      'This account is registered as a Clinic Patient. Please use Patient Sign In, or create a Clinic account.'
    );
  }

  if (params.expectedRole === 'patient' && actualRole === 'staff') {
    await signOut(auth);
    throw new Error(
      'This account is registered as Clinic Staff. Please use Clinic Sign In instead.'
    );
  }

  await ensureUserProfileInFirestore(cred.user, actualRole);
  return cred.user;
}

export async function signInWithGoogleRole(expectedRole: UserRole): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
  const staffSnap = await getDoc(doc(db, 'staff', cred.user.uid));
  const isBootstrapped =
    cred.user.email === BOOTSTRAPPED_STAFF_EMAIL && cred.user.emailVerified;

  const existingRole: UserRole | null =
    isBootstrapped || staffSnap.exists()
      ? 'staff'
      : userSnap.exists()
      ? (userSnap.data()?.role as UserRole)
      : null;

  if (existingRole && existingRole !== expectedRole) {
    await signOut(auth);
    throw new Error(
      existingRole === 'staff'
        ? 'This Google account is registered as Clinic Staff. Please use Clinic Sign In.'
        : 'This Google account is registered as a Clinic Patient. Please use Patient Sign In.'
    );
  }

  await ensureUserProfileInFirestore(cred.user, expectedRole);
  return cred.user;
}

export async function fetchPublicCatalogFromFirestore(): Promise<{
  doctors: Doctor[];
  slots: Slot[];
  hasSeededMeta: boolean;
}> {
  let doctors: Doctor[] = [];
  let slots: Slot[] = [];
  let hasSeededMeta = false;

  try {
    const metaSnap = await getDoc(doc(db, 'clinic_meta', 'seed'));
    hasSeededMeta = metaSnap.exists() && Boolean(metaSnap.data()?.seeded);
  } catch {
    hasSeededMeta = false;
  }

  try {
    const docQ = query(
      collection(db, 'doctors'),
      where('active', '==', true),
      limit(50)
    );
    const docSnap = await getDocs(docQ);
    doctors = docSnap.docs.map((d) => d.data() as Doctor);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'doctors');
  }

  try {
    const slotQ = query(
      collection(db, 'slots'),
      where('published', '==', true),
      limit(50)
    );
    const slotSnap = await getDocs(slotQ);
    slots = slotSnap.docs.map((s) =>
      normalizeSlotRecord(s.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'slots');
  }

  return { doctors, slots, hasSeededMeta };
}

export async function fetchAppointmentsFromFirestore(
  user: User,
  role: UserRole
): Promise<Appointment[]> {
  try {
    const base = collection(db, 'appointments');
    const q =
      role === 'staff'
        ? query(base, limit(50))
        : query(base, where('patient_id', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      normalizeAppointmentRecord(d.data() as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'appointments');
  }
}

export async function fetchStaffMembersFromFirestore(): Promise<StaffMember[]> {
  try {
    const q = query(collection(db, 'staff'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StaffMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'staff');
  }
}

export async function upgradeLegacySlotsIfNeeded(): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'slots'), limit(50)));
    const batch = writeBatch(db);
    let updates = 0;

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (typeof data.max_members !== 'number' || typeof data.booked_count !== 'number') {
        const bookedCount = data.is_booked ? 1 : 0;
        const maxMembers = 5;
        batch.update(d.ref, {
          max_members: maxMembers,
          booked_count: bookedCount,
          is_booked: bookedCount >= maxMembers,
          updatedAt: serverTimestamp(),
        });
        updates += 1;
      }
    }

    if (updates > 0) {
      await batch.commit();
    }
  } catch {
    // Non-fatal if already migrated
  }
}

export async function seedClinicDatabaseInFirestore(user: User): Promise<void> {
  try {
    const metaRef = doc(db, 'clinic_meta', 'seed');
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists()) {
      await upgradeLegacySlotsIfNeeded();
      return;
    }

    const doctorSnaps = await Promise.all(
      SEED_DOCTORS.map((d) => getDoc(doc(db, 'doctors', d.id)))
    );
    const doctorsBatch = writeBatch(db);
    let doctorWrites = 0;

    SEED_DOCTORS.forEach((doctor, idx) => {
      if (!doctorSnaps[idx]?.exists()) {
        doctorsBatch.set(doc(db, 'doctors', doctor.id), {
          ...doctor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        doctorWrites += 1;
      }
    });

    if (doctorWrites > 0) {
      await doctorsBatch.commit();
    }

    const seedSlots = createSeedSlots();
    const slotSnaps = await Promise.all(
      seedSlots.map((s) => getDoc(doc(db, 'slots', s.id)))
    );
    const slotsBatch = writeBatch(db);

    seedSlots.forEach((slot, idx) => {
      if (!slotSnaps[idx]?.exists()) {
        slotsBatch.set(doc(db, 'slots', slot.id), {
          ...slot,
          booked_count: 0,
          is_booked: false,
          last_appointment_id: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    slotsBatch.set(metaRef, {
      seeded: true,
      seededBy: user.uid,
      seededAt: serverTimestamp(),
    });

    await slotsBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clinic_meta/seed');
  }
}

export async function bookSlotInFirestore(params: {
  slot: Slot;
  patientId: string;
  patientName: string;
  patientEmail: string;
  reason: string;
  paymentMethod: PaymentMethod;
  paymentRef: string;
}): Promise<Appointment> {
  const validation = validateAppointmentInput({
    slot_id: params.slot.id,
    reason: params.reason,
    patient_name: params.patientName,
    patient_email: params.patientEmail,
    payment_method: params.paymentMethod,
    upi_or_card_ref: params.paymentRef,
  });

  if (!validation.valid) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid booking input.');
  }

  const appointmentId = createSanitizedId('appt', params.slot.id);
  const paymentId = generateDemoPaymentId();
  const slotRef = doc(db, 'slots', params.slot.id);
  const appointmentRef = doc(db, 'appointments', appointmentId);
  const memberRef = doc(db, 'slots', params.slot.id, 'members', params.patientId);
  const trimmedEmail = params.patientEmail.trim();

  const payload = {
    id: appointmentId,
    slot_id: params.slot.id,
    patient_id: params.patientId,
    patient_name: params.patientName.trim(),
    ...(trimmedEmail.length >= 3 ? { patient_email: trimmedEmail } : {}),
    doctor_id: params.slot.doctor_id,
    status: 'confirmed' as const,
    reason: params.reason.trim(),
    amount_paid: BOOKING_FEE_INR,
    payment_status: 'paid' as const,
    payment_id: paymentId,
    payment_method: params.paymentMethod,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const slotSnap = await tx.get(slotRef);
      if (!slotSnap.exists()) {
        throw new Error('Selected slot does not exist in Firestore.');
      }

      const memberSnap = await tx.get(memberRef);
      if (memberSnap.exists()) {
        throw new Error('You already have a confirmed appointment for this slot.');
      }

      const rawSlot = slotSnap.data() as Record<string, unknown>;
      const normalized = normalizeSlotRecord(rawSlot);
      const maxMembers = getSlotMaxMembers(normalized);
      const currentBooked = getSlotBookedCount(normalized);

      if (!normalized.published) {
        throw new Error('Selected slot is no longer published.');
      }
      if (currentBooked >= maxMembers) {
        throw new Error('This slot is full. Please choose another available time.');
      }

      const nextBooked = currentBooked + 1;
      const slotUpdate: Record<string, unknown> = {
        booked_count: nextBooked,
        is_booked: nextBooked >= maxMembers,
        last_appointment_id: appointmentId,
        updatedAt: serverTimestamp(),
      };
      if (typeof rawSlot.max_members !== 'number') {
        slotUpdate.max_members = maxMembers;
      }

      tx.set(appointmentRef, payload);
      tx.set(memberRef, {
        patient_id: params.patientId,
        appointment_id: appointmentId,
        createdAt: serverTimestamp(),
      });
      tx.update(slotRef, slotUpdate);
    });

    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already have a confirmed') ||
        error.message.includes('slot is full') ||
        error.message.includes('does not exist') ||
        error.message.includes('no longer published'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
  }
}

export async function cancelAppointmentInFirestore(
  appointment: Appointment
): Promise<void> {
  const apptRef = doc(db, 'appointments', appointment.id);
  const slotRef = doc(db, 'slots', appointment.slot_id);
  const memberRef = doc(db, 'slots', appointment.slot_id, 'members', appointment.patient_id);

  try {
    await runTransaction(db, async (tx) => {
      const apptSnap = await tx.get(apptRef);
      const slotSnap = await tx.get(slotRef);
      const memberSnap = await tx.get(memberRef);

      if (!apptSnap.exists()) {
        throw new Error('Appointment record not found.');
      }
      if (apptSnap.data()?.status === 'cancelled') {
        throw new Error('This appointment is already cancelled.');
      }
      if (!slotSnap.exists()) {
        throw new Error('Associated slot record not found.');
      }

      const rawSlot = slotSnap.data() as Record<string, unknown>;
      const normalized = normalizeSlotRecord(rawSlot);
      const maxMembers = getSlotMaxMembers(normalized);
      const currentBooked = getSlotBookedCount(normalized);
      const nextBooked = Math.max(0, currentBooked - 1);

      const slotUpdate: Record<string, unknown> = {
        booked_count: nextBooked,
        is_booked: nextBooked >= maxMembers,
        last_appointment_id: appointment.id,
        updatedAt: serverTimestamp(),
      };
      if (typeof rawSlot.max_members !== 'number') {
        slotUpdate.max_members = maxMembers;
      }

      tx.update(apptRef, {
        status: 'cancelled',
        payment_status: 'refunded',
        updatedAt: serverTimestamp(),
      });
      tx.update(slotRef, slotUpdate);
      if (memberSnap.exists()) {
        tx.delete(memberRef);
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already cancelled') || error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `appointments/${appointment.id}`
    );
  }
}

export async function createDoctorInFirestore(input: {
  name: string;
  specialty: string;
  credentials?: string;
  room?: string;
  bio?: string;
}): Promise<Doctor> {
  const validation = validateDoctorInput(input);
  if (!validation.valid) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid doctor input.');
  }

  const id = createSanitizedId('doc', input.name);
  const doctor: Doctor = {
    id,
    name: input.name.trim(),
    specialty: input.specialty.trim(),
    credentials: (input.credentials ?? '').trim() || 'MD',
    room: (input.room ?? '').trim() || 'Clinic Suite',
    bio: (input.bio ?? '').trim(),
    active: true,
  };

  try {
    await setDoc(doc(db, 'doctors', id), {
      ...doctor,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return doctor;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `doctors/${id}`);
  }
}

export async function createSlotInFirestore(
  input: {
    doctor_id: string;
    start_at: string;
    end_at: string;
    max_members: number;
  },
  existingSlots: Slot[]
): Promise<Slot> {
  const validation = validateSlotInput(input, existingSlots);
  if (!validation.valid) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid slot input.');
  }

  const id = createSanitizedId('slot', input.doctor_id);
  const slot: Slot = {
    id,
    doctor_id: input.doctor_id,
    start_at: input.start_at,
    end_at: input.end_at,
    max_members: Math.floor(input.max_members),
    booked_count: 0,
    is_booked: false,
    published: true,
    last_appointment_id: null,
  };

  try {
    await setDoc(doc(db, 'slots', id), {
      ...slot,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return slot;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `slots/${id}`);
  }
}

export async function deleteSlotInFirestore(slotId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'slots', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `slots/${slotId}`);
  }
}

export async function addStaffMemberInFirestore(params: {
  uid: string;
  email: string;
  name: string;
  addedByUid: string;
}): Promise<void> {
  const validation = validateStaffInput({
    uid: params.uid,
    email: params.email,
    name: params.name,
  });
  if (!validation.valid) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid staff member details.');
  }

  const trimmedUid = params.uid.trim();
  const staffRef = doc(db, 'staff', trimmedUid);

  try {
    const existingSnap = await getDoc(staffRef);
    if (existingSnap.exists()) {
      throw new Error('This UID is already registered in the Reception Staff registry.');
    }

    await setDoc(staffRef, {
      uid: trimmedUid,
      email: params.email.trim(),
      name: params.name.trim(),
      addedBy: params.addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already registered')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `staff/${trimmedUid}`);
  }
}
