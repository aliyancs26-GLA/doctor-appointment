import {
  CheckCircle2,
  Database,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatFirestoreFriendlyError } from '../lib/clinicService';
import type {
  Appointment,
  Doctor,
  Slot,
  StaffMember,
  UserRole,
} from '../types/clinic';
import {
  calculateClinicTotals,
  formatDateHeading,
  formatTimeRange,
  getSlotBookedCount,
  getSlotMaxMembers,
  getSlotRemainingSpots,
  isSlotFull,
} from '../utils/clinicRules';
import {
  BOOKING_FEE_INR,
  VALIDATION_LIMITS,
  validateDoctorInput,
  validateSlotInput,
  validateStaffInput,
} from '../utils/validation';

interface ClinicConsolePageProps {
  doctors: Doctor[];
  slots: Slot[];
  appointments: Appointment[];
  staffMembers: StaffMember[];
  isSignedIn: boolean;
  firestoreRole: UserRole;
  hasSeededMeta: boolean;
  onSeedDatabase: () => Promise<void>;
  onAddDoctor: (input: {
    name: string;
    specialty: string;
    credentials?: string;
    room?: string;
    bio?: string;
  }) => Promise<void>;
  onAddSlot: (input: {
    doctor_id: string;
    start_at: string;
    end_at: string;
    max_members: number;
  }) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onCancelAppointment: (appointment: Appointment) => Promise<void>;
  onAddStaffMember: (input: { uid: string; email: string; name: string }) => Promise<void>;
  onOpenClinicAuth: () => void;
  onGoToFindDoctor: () => void;
}

export function ClinicConsolePage({
  doctors,
  slots,
  appointments,
  staffMembers,
  isSignedIn,
  firestoreRole,
  hasSeededMeta,
  onSeedDatabase,
  onAddDoctor,
  onAddSlot,
  onDeleteSlot,
  onCancelAppointment,
  onAddStaffMember,
  onOpenClinicAuth,
  onGoToFindDoctor,
}: ClinicConsolePageProps) {
  const isAuthorizedStaff = isSignedIn && firestoreRole === 'staff';

  // Add Doctor Form State
  const [docName, setDocName] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('');
  const [docCredentials, setDocCredentials] = useState('MD');
  const [docRoom, setDocRoom] = useState('');
  const [docBio, setDocBio] = useState('');
  const [docErrors, setDocErrors] = useState<Record<string, string>>({});
  const [docSaving, setDocSaving] = useState(false);

  // Add Slot Form State
  const tomorrowDate = useMemo(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  }, []);
  const [slotDoctorId, setSlotDoctorId] = useState(doctors[0]?.id ?? '');
  const [slotDate, setSlotDate] = useState(tomorrowDate);
  const [slotStart, setSlotStart] = useState('15:00');
  const [slotEnd, setSlotEnd] = useState('15:30');
  const [slotMaxMembers, setSlotMaxMembers] = useState('5');
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});
  const [slotSaving, setSlotSaving] = useState(false);

  // Staff Member Form State
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffErrors, setStaffErrors] = useState<Record<string, string>>({});
  const [staffSaving, setStaffSaving] = useState(false);

  // Appointment Filter & Feedback
  const [apptFilter, setApptFilter] = useState<'all' | 'confirmed' | 'cancelled'>('all');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const doctorMap = useMemo(
    () => new Map(doctors.map((d) => [d.id, d])),
    [doctors]
  );
  const slotMap = useMemo(
    () => new Map(slots.map((s) => [s.id, s])),
    [slots]
  );

  const sortedSlots = useMemo(
    () => [...slots].sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [slots]
  );

  const visibleAppointments = useMemo(
    () =>
      appointments.filter((a) =>
        apptFilter === 'all' ? true : a.status === apptFilter
      ),
    [appointments, apptFilter]
  );

  const totals = useMemo(() => calculateClinicTotals(appointments), [appointments]);

  const handleDoctorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const check = validateDoctorInput({
      name: docName,
      specialty: docSpecialty,
      credentials: docCredentials,
      room: docRoom,
      bio: docBio,
    });

    if (!check.valid) {
      setDocErrors(check.errors);
      return;
    }

    setDocErrors({});
    setDocSaving(true);
    try {
      await onAddDoctor({
        name: docName.trim(),
        specialty: docSpecialty.trim(),
        credentials: docCredentials.trim(),
        room: docRoom.trim(),
        bio: docBio.trim(),
      });
      setDocName('');
      setDocSpecialty('');
      setDocRoom('');
      setDocBio('');
      setBanner({
        type: 'success',
        text: 'New physician added to the clinic directory.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: formatFirestoreFriendlyError(err),
      });
    } finally {
      setDocSaving(false);
    }
  };

  const handleSlotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const chosenDoctor = slotDoctorId || doctors[0]?.id || '';
    const startIso = `${slotDate}T${slotStart}:00Z`;
    const endIso = `${slotDate}T${slotEnd}:00Z`;
    const parsedCapacity = Number(slotMaxMembers);

    const check = validateSlotInput(
      {
        doctor_id: chosenDoctor,
        start_at: startIso,
        end_at: endIso,
        max_members: Number.isFinite(parsedCapacity) ? parsedCapacity : 0,
      },
      slots
    );

    if (!check.valid) {
      setSlotErrors(check.errors);
      return;
    }

    setSlotErrors({});
    setSlotSaving(true);
    try {
      await onAddSlot({
        doctor_id: chosenDoctor,
        start_at: startIso,
        end_at: endIso,
        max_members: parsedCapacity,
      });
      setBanner({
        type: 'success',
        text: `New appointment slot published with capacity for ${parsedCapacity} ${parsedCapacity === 1 ? 'patient' : 'patients'}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: formatFirestoreFriendlyError(err),
      });
    } finally {
      setSlotSaving(false);
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      await onSeedDatabase();
      setBanner({
        type: 'success',
        text: 'Initial doctors and multi-capacity appointment slots have been published to Firestore.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: formatFirestoreFriendlyError(err),
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const check = validateStaffInput({
      uid: staffUid,
      email: staffEmail,
      name: staffName,
    });
    if (!check.valid) {
      setStaffErrors(check.errors);
      return;
    }

    const trimmedUid = staffUid.trim();
    if (staffMembers.some((m) => m.uid === trimmedUid)) {
      setStaffErrors({
        uid: 'This Firebase Auth UID is already registered in the Reception Staff list.',
      });
      return;
    }

    setStaffErrors({});
    setStaffSaving(true);
    try {
      await onAddStaffMember({
        uid: trimmedUid,
        email: staffEmail.trim(),
        name: staffName.trim(),
      });
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      setBanner({
        type: 'success',
        text: 'Reception staff access granted.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: formatFirestoreFriendlyError(err),
      });
    } finally {
      setStaffSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Role Badge */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Clinic Reception Console
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Manage clinic physicians, set slot member capacities, and oversee bookings and ₹{BOOKING_FEE_INR} payments.
          </p>
        </div>

        {isAuthorizedStaff && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-lg self-start lg:self-auto">
            <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>Signed in as Clinic Staff</span>
          </span>
        )}
      </div>

      {/* Strict Lock Gate for Non-Staff / Signed-out Visitors */}
      {!isAuthorizedStaff ? (
        <section className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
          <div className="flex items-start gap-4">
            <Lock className="h-6 w-6 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Clinic Staff Account Required
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isSignedIn
                  ? 'You are signed in with a Patient account. Clinic Console is strictly reserved for authorized Clinic Reception Staff.'
                  : 'Clinic Console is locked to signed-in Clinic (Reception Staff) accounts. Sign in or register a Clinic Staff account to manage doctors, slot capacities, and payments.'}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                {!isSignedIn ? (
                  <button
                    type="button"
                    onClick={onOpenClinicAuth}
                    className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Clinic Sign In / Sign Up
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToFindDoctor}
                    className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                  >
                    Return to Find Doctor
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {!hasSeededMeta && (
            <div className="bg-teal-50 border border-teal-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database
                  className="h-5 w-5 text-teal-800 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="text-sm">
                  <p className="font-semibold text-teal-950">
                    Initialize Live Clinic Directory in Firestore
                  </p>
                  <p className="mt-0.5 text-teal-900">
                    Publish the starter 4 clinic physicians and 6 multi-capacity appointment slots to your cloud database.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSeedClick}
                disabled={seeding}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {seeding ? 'Publishing...' : 'Publish Seed Data'}
              </button>
            </div>
          )}

          {banner && (
            <div
              role={banner.type === 'error' ? 'alert' : 'status'}
              className={`p-4 rounded-xl border text-sm ${
                banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* Clinic Operations & Payment Summary Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Active Doctors</p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                {doctors.filter((d) => d.active).length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Open Slots</p>
              <p className="mt-1.5 text-2xl font-semibold text-teal-800 font-mono tabular-nums">
                {slots.filter((s) => s.published && !isSlotFull(s)).length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Confirmed Bookings</p>
              <p className="mt-1.5 text-2xl font-semibold text-emerald-800 font-mono tabular-nums">
                {totals.confirmedCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Payments Collected</p>
              <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
                ₹{totals.totalCollectedInr.toLocaleString('en-IN')}
              </p>
              {totals.totalRefundedInr > 0 && (
                <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                  ₹{totals.totalRefundedInr.toLocaleString('en-IN')} refunded
                </p>
              )}
            </div>
          </section>

          {/* Forms Grid: Add Doctor & Publish Slot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add Physician Form */}
            <section
              aria-labelledby="add-doctor-heading"
              className="bg-white border border-slate-200 rounded-xl p-6"
            >
              <h2 id="add-doctor-heading" className="text-lg font-semibold text-slate-900">
                Add Clinic Physician
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Add a physician to the clinic directory shown on Find Doctor.
              </p>

              <form onSubmit={handleDoctorSubmit} noValidate className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="doc-name"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Physician Name
                    </label>
                    <input
                      id="doc-name"
                      type="text"
                      value={docName}
                      onChange={(e) => setDocName(e.target.value)}
                      maxLength={VALIDATION_LIMITS.DOCTOR_NAME_MAX}
                      placeholder="e.g., Dr. Elena Rostova"
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    {docErrors.name && (
                      <p className="mt-1 text-xs text-rose-700">{docErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="doc-specialty"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Specialty
                    </label>
                    <input
                      id="doc-specialty"
                      type="text"
                      value={docSpecialty}
                      onChange={(e) => setDocSpecialty(e.target.value)}
                      maxLength={VALIDATION_LIMITS.DOCTOR_SPECIALTY_MAX}
                      placeholder="e.g., Neurology"
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    {docErrors.specialty && (
                      <p className="mt-1 text-xs text-rose-700">{docErrors.specialty}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="doc-credentials"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Credentials
                    </label>
                    <input
                      id="doc-credentials"
                      type="text"
                      value={docCredentials}
                      onChange={(e) => setDocCredentials(e.target.value)}
                      maxLength={VALIDATION_LIMITS.DOCTOR_CREDENTIALS_MAX}
                      placeholder="e.g., MD, FAAN"
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="doc-room"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Consultation Room
                    </label>
                    <input
                      id="doc-room"
                      type="text"
                      value={docRoom}
                      onChange={(e) => setDocRoom(e.target.value)}
                      maxLength={VALIDATION_LIMITS.DOCTOR_ROOM_MAX}
                      placeholder="e.g., Suite 301"
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="doc-bio"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Clinical Focus Summary
                  </label>
                  <textarea
                    id="doc-bio"
                    rows={2}
                    value={docBio}
                    onChange={(e) => setDocBio(e.target.value)}
                    maxLength={VALIDATION_LIMITS.DOCTOR_BIO_MAX}
                    placeholder="Brief description of services and patient care focus."
                    className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>

                <button
                  type="submit"
                  disabled={docSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{docSaving ? 'Saving...' : 'Add Physician'}</span>
                </button>
              </form>
            </section>

            {/* Publish Slot Form with max_members */}
            <section
              aria-labelledby="publish-slot-heading"
              className="bg-white border border-slate-200 rounded-xl p-6"
            >
              <h2 id="publish-slot-heading" className="text-lg font-semibold text-slate-900">
                Publish Availability Slot
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Set member capacity per slot with automatic time-overlap protection.
              </p>

              <form onSubmit={handleSlotSubmit} noValidate className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="slot-doctor"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Physician
                  </label>
                  <select
                    id="slot-doctor"
                    value={slotDoctorId || doctors[0]?.id || ''}
                    onChange={(e) => setSlotDoctorId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    {doctors
                      .filter((d) => d.active)
                      .map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} — {doc.specialty}
                        </option>
                      ))}
                  </select>
                  {slotErrors.doctor_id && (
                    <p className="mt-1 text-xs text-rose-700">{slotErrors.doctor_id}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="slot-date"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Date
                    </label>
                    <input
                      id="slot-date"
                      type="date"
                      value={slotDate}
                      onChange={(e) => setSlotDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="slot-max-members"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Max Members (Capacity)
                    </label>
                    <input
                      id="slot-max-members"
                      type="number"
                      min={VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MIN}
                      max={VALIDATION_LIMITS.SLOT_MAX_MEMBERS_MAX}
                      step={1}
                      required
                      value={slotMaxMembers}
                      onChange={(e) => setSlotMaxMembers(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    {slotErrors.max_members && (
                      <p className="mt-1 text-xs text-rose-700">{slotErrors.max_members}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="slot-start"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Start Time (UTC)
                    </label>
                    <input
                      id="slot-start"
                      type="time"
                      value={slotStart}
                      onChange={(e) => setSlotStart(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    {slotErrors.start_at && (
                      <p className="mt-1 text-xs text-rose-700">{slotErrors.start_at}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="slot-end"
                      className="block text-xs font-medium text-slate-700"
                    >
                      End Time (UTC)
                    </label>
                    <input
                      id="slot-end"
                      type="time"
                      value={slotEnd}
                      onChange={(e) => setSlotEnd(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                    />
                    {slotErrors.end_at && (
                      <p className="mt-1 text-xs text-rose-700">{slotErrors.end_at}</p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={slotSaving || doctors.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{slotSaving ? 'Publishing...' : 'Publish Slot'}</span>
                </button>
              </form>
            </section>
          </div>

          {/* Published Slots Ledger with Capacity */}
          <section
            aria-labelledby="slots-ledger-heading"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 id="slots-ledger-heading" className="text-base font-semibold text-slate-900">
                Published Availability Schedule
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {sortedSlots.length} total slots
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-3 px-6">Physician</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Window</th>
                    <th className="py-3 px-4">Capacity</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedSlots.map((slot) => {
                    const doc = doctorMap.get(slot.doctor_id);
                    const booked = getSlotBookedCount(slot);
                    const max = getSlotMaxMembers(slot);
                    const remaining = getSlotRemainingSpots(slot);
                    const full = isSlotFull(slot);

                    return (
                      <tr key={slot.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-6 font-medium text-slate-900">
                          {doc?.name ?? slot.doctor_id}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {formatDateHeading(slot.start_at)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatTimeRange(slot.start_at, slot.end_at)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {booked} / {max} booked
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {full ? (
                            <span className="text-xs font-medium text-rose-700">
                              Full
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-emerald-800">
                              Open · {remaining} left
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <button
                            type="button"
                            disabled={booked > 0}
                            onClick={async () => {
                              setBanner(null);
                              try {
                                await onDeleteSlot(slot.id);
                                setBanner({
                                  type: 'success',
                                  text: 'Slot removed from published availability.',
                                });
                              } catch (err) {
                                setBanner({
                                  type: 'error',
                                  text: formatFirestoreFriendlyError(err),
                                });
                              }
                            }}
                            aria-label={`Remove slot ${slot.id}`}
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-md transition-colors ${
                              booked > 0
                                ? 'text-slate-400 cursor-not-allowed'
                                : 'text-rose-700 hover:bg-rose-50'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* All Clinic Appointments & Payments Table */}
          <section
            aria-labelledby="all-appointments-heading"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2
                id="all-appointments-heading"
                className="text-base font-semibold text-slate-900"
              >
                All Patient Appointments & Payments
              </h2>

              <div
                role="group"
                aria-label="Filter clinic appointments"
                className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit"
              >
                {(['all', 'confirmed', 'cancelled'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setApptFilter(status)}
                    aria-pressed={apptFilter === status}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      apptFilter === status
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {visibleAppointments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-600">
                No appointments match this status filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Doctor</th>
                      <th className="py-3 px-4">Slot Time</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Payment Status</th>
                      <th className="py-3 px-4">Payment ID</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleAppointments.map((appt) => {
                      const slot = slotMap.get(appt.slot_id);
                      const doc = doctorMap.get(appt.doctor_id ?? slot?.doctor_id ?? '');
                      const isConfirming = confirmCancelId === appt.id;

                      return (
                        <tr key={appt.id} className="align-top hover:bg-slate-50/50">
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-900">
                              {appt.patient_name || appt.patient_id}
                            </p>
                            {appt.patient_email && (
                              <p className="text-xs text-slate-500">{appt.patient_email}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 whitespace-nowrap">
                            {doc?.name ?? 'Clinic Physician'}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {slot ? (
                              <>
                                <p>{formatDateHeading(slot.start_at)}</p>
                                <p className="font-mono tabular-nums">
                                  {formatTimeRange(slot.start_at, slot.end_at)}
                                </p>
                              </>
                            ) : (
                              appt.slot_id
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 max-w-xs">
                            {appt.reason}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {appt.status === 'confirmed' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 capitalize">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                <span>confirmed</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-800 capitalize">
                                <XCircle className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                                <span>cancelled</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                            ₹{appt.amount_paid ?? BOOKING_FEE_INR}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`text-xs font-semibold ${
                                appt.payment_status === 'refunded'
                                  ? 'text-amber-800'
                                  : 'text-emerald-800'
                              }`}
                            >
                              {appt.payment_status === 'refunded' ? 'Refunded' : 'Paid'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                            {appt.payment_id}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {appt.status === 'confirmed' && !isConfirming && (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(appt.id)}
                                aria-label={`Cancel booking for ${appt.patient_name || appt.patient_id} (${appt.id})`}
                                className="px-3 py-1.5 text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
                              >
                                Cancel Booking
                              </button>
                            )}
                            {isConfirming && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(null)}
                                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                                >
                                  Keep
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setBanner(null);
                                    try {
                                      await onCancelAppointment(appt);
                                      setConfirmCancelId(null);
                                      setBanner({
                                        type: 'success',
                                        text: `Appointment ${appt.id} cancelled, 1 slot spot reopened, and ₹${appt.amount_paid ?? BOOKING_FEE_INR} payment (${appt.payment_id}) marked refunded.`,
                                      });
                                    } catch (err) {
                                      setBanner({
                                        type: 'error',
                                        text: formatFirestoreFriendlyError(err),
                                      });
                                    }
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-md"
                                >
                                  Refund & Cancel
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Reception Staff Access Management */}
          <section
            aria-labelledby="staff-registry-heading"
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2
                id="staff-registry-heading"
                className="text-base font-semibold text-slate-900"
              >
                Reception Staff Access Registry
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Grant access by entering an existing user’s Firebase Auth UID (letters and numbers only — no ‘@’), or have new reception staff register directly via Clinic Sign In / Sign Up.
              </p>
            </div>

            {staffMembers.length > 0 && (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {staffMembers.map((member) => (
                  <li
                    key={member.uid}
                    className="px-4 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-medium text-slate-900">{member.name}</span>
                    <span className="text-xs font-mono text-slate-500">
                      {member.email} · {member.uid}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleStaffSubmit}
              noValidate
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start"
            >
              <div>
                <label
                  htmlFor="staff-uid"
                  className="block text-xs font-medium text-slate-700"
                >
                  Firebase Auth UID
                </label>
                <input
                  id="staff-uid"
                  type="text"
                  value={staffUid}
                  onChange={(e) => setStaffUid(e.target.value)}
                  maxLength={VALIDATION_LIMITS.ID_MAX_LENGTH}
                  placeholder="e.g., 9avQmj8EWxVT23TL..."
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                {staffErrors.uid && (
                  <p className="mt-1 text-xs text-rose-700">{staffErrors.uid}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="staff-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Staff Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  maxLength={VALIDATION_LIMITS.STAFF_EMAIL_MAX}
                  placeholder="reception@clinic.org"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                {staffErrors.email && (
                  <p className="mt-1 text-xs text-rose-700">{staffErrors.email}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="staff-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="staff-name"
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  maxLength={VALIDATION_LIMITS.STAFF_NAME_MAX}
                  placeholder="Staff Name"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                {staffErrors.name && (
                  <p className="mt-1 text-xs text-rose-700">{staffErrors.name}</p>
                )}
              </div>
              <div className="sm:pt-5">
                <button
                  type="submit"
                  disabled={staffSaving}
                  className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {staffSaving ? 'Granting...' : 'Add Staff'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
