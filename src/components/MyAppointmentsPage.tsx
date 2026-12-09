import { CalendarX2, CheckCircle2, Lock, Receipt, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatFirestoreFriendlyError } from '../lib/clinicService';
import type { Appointment, Doctor, Slot, UserRole } from '../types/clinic';
import { formatDateHeading, formatTimeRange } from '../utils/clinicRules';
import { BOOKING_FEE_INR } from '../utils/validation';

interface MyAppointmentsPageProps {
  appointments: Appointment[];
  doctors: Doctor[];
  slots: Slot[];
  isSignedIn: boolean;
  userRole: UserRole;
  onCancelAppointment: (appointment: Appointment) => Promise<void>;
  onBrowseSlots: () => void;
  onOpenPatientAuth: () => void;
}

export function MyAppointmentsPage({
  appointments,
  doctors,
  slots,
  isSignedIn,
  userRole,
  onCancelAppointment,
  onBrowseSlots,
  onOpenPatientAuth,
}: MyAppointmentsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'cancelled'>(
    'all'
  );
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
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

  const confirmedCount = appointments.filter((a) => a.status === 'confirmed').length;
  const cancelledCount = appointments.filter((a) => a.status === 'cancelled').length;

  const filtered = useMemo(() => {
    return appointments
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'confirmed' ? -1 : 1;
        }
        const slotA = slotMap.get(a.slot_id)?.start_at ?? '';
        const slotB = slotMap.get(b.slot_id)?.start_at ?? '';
        return slotA.localeCompare(slotB);
      });
  }, [appointments, statusFilter, slotMap]);

  const handleConfirmCancel = async (appt: Appointment) => {
    setCancellingId(appt.id);
    setFeedback(null);
    try {
      await onCancelAppointment(appt);
      setConfirmingId(null);
      setFeedback({
        type: 'success',
        text: `Appointment ${appt.id} has been cancelled, 1 slot spot is now open again, and your ₹${appt.amount_paid ?? BOOKING_FEE_INR} payment (${appt.payment_id}) will be refunded.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: formatFirestoreFriendlyError(err),
      });
    } finally {
      setCancellingId(null);
    }
  };

  if (!isSignedIn || userRole !== 'patient') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Appointments
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Sign in with a Patient account to view confirmed bookings, payment receipts, and manage cancellations.
          </p>
        </div>

        <section className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
          <div className="flex items-start gap-4">
            <Lock className="h-6 w-6 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Patient Account Required
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isSignedIn && userRole === 'staff'
                  ? 'You are currently signed in as Clinic Staff. Switch to a Patient account to book personal appointments or view My Appointments.'
                  : 'Anonymous and guest bookings are disabled. Sign in or create a Patient account to reserve open slots and view your bookings.'}
              </p>
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950">
                A ₹300 booking fee is required to confirm your slot and prevent fake bookings. If you cancel your appointment, the ₹300 payment will be refunded.
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={onOpenPatientAuth}
                    className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                  >
                    Patient Sign In / Sign Up
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBrowseSlots}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Browse Available Slots
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Appointments
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Review confirmed clinic bookings, payment receipts, or cancel a visit to free 1 slot spot and receive a refund.
          </p>
        </div>

        <button
          type="button"
          onClick={onBrowseSlots}
          className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Book New Appointment
        </button>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 text-sm text-amber-950">
        A ₹{BOOKING_FEE_INR} booking fee is required to confirm your slot and prevent fake bookings. If you cancel your appointment, the ₹{BOOKING_FEE_INR} payment will be refunded.
      </div>

      {/* Summary Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Confirmed Visits</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-800 font-mono tabular-nums">
            {confirmedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Cancelled & Refunded</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {cancelledCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Records</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {appointments.length}
          </p>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded-xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Status Filter Tabs */}
      <div
        role="group"
        aria-label="Filter appointments by status"
        className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit"
      >
        {(
          [
            { key: 'all', label: 'All Appointments' },
            { key: 'confirmed', label: 'Confirmed' },
            { key: 'cancelled', label: 'Cancelled' },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              aria-pressed={active}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Appointments List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <CalendarX2 className="h-8 w-8 text-slate-400 mx-auto" aria-hidden="true" />
          <p className="mt-3 text-base font-medium text-slate-900">
            No appointments in this view
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Browse published clinic availability to schedule your next consultation.
          </p>
          <button
            type="button"
            onClick={onBrowseSlots}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            View Available Slots
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.map((appt) => {
            const slot = slotMap.get(appt.slot_id);
            const doctor = doctorMap.get(appt.doctor_id ?? slot?.doctor_id ?? '');
            const isConfirming = confirmingId === appt.id;
            const isBusy = cancellingId === appt.id;

            return (
              <article key={appt.id} className="p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="text-base font-semibold text-slate-900">
                        {doctor?.name ?? 'Clinic Physician'}
                      </h2>
                      <span className="text-xs text-slate-500">
                        {doctor?.specialty ?? 'Consultation'}
                        {doctor?.room ? ` · ${doctor.room}` : ''}
                      </span>
                    </div>

                    {slot && (
                      <p className="text-sm text-slate-700">
                        <span>{formatDateHeading(slot.start_at)}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums font-medium">
                          {formatTimeRange(slot.start_at, slot.end_at)}
                        </span>
                      </p>
                    )}

                    <p className="text-sm text-slate-600">
                      <span className="font-medium text-slate-700">Visit reason:</span>{' '}
                      {appt.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Receipt className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>₹{appt.amount_paid ?? BOOKING_FEE_INR}</span>
                      </span>
                      <span>
                        Payment:{' '}
                        <strong
                          className={
                            appt.payment_status === 'refunded'
                              ? 'text-amber-800 uppercase'
                              : 'text-emerald-800 uppercase'
                          }
                        >
                          {appt.payment_status}
                        </strong>
                      </span>
                      <span>Payment ID: {appt.payment_id}</span>
                      <span>Booking ID: {appt.id}</span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
                    {appt.status === 'confirmed' ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800">
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-700"
                          aria-hidden="true"
                        />
                        <span>Confirmed</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-800">
                        <XCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
                        <span>Cancelled · Refunded</span>
                      </span>
                    )}

                    {appt.status === 'confirmed' && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(appt.id)}
                        aria-label={`Cancel appointment with ${doctor?.name ?? 'physician'} (${appt.id})`}
                        className="px-3.5 py-2 text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Cancel Appointment
                      </button>
                    )}
                  </div>
                </div>

                {isConfirming && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-sm text-slate-800">
                      Cancel this confirmed booking? One spot in this slot will open up and your ₹{appt.amount_paid ?? BOOKING_FEE_INR} payment will be refunded.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        disabled={isBusy}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        Keep Slot
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmCancel(appt)}
                        disabled={isBusy}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors disabled:opacity-60"
                      >
                        {isBusy ? 'Cancelling...' : 'Confirm Cancellation & Refund'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
