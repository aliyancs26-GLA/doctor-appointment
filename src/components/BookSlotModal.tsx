import { CheckCircle2, CreditCard, ShieldCheck, Smartphone, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { formatFirestoreFriendlyError } from '../lib/clinicService';
import type { Appointment, Doctor, PaymentMethod, Slot } from '../types/clinic';
import {
  formatDateHeading,
  formatDurationMinutes,
  formatTimeRange,
  getSlotMaxMembers,
  getSlotRemainingSpots,
} from '../utils/clinicRules';
import {
  BOOKING_FEE_INR,
  VALIDATION_LIMITS,
  validateAppointmentInput,
} from '../utils/validation';

interface BookSlotModalProps {
  slot: Slot;
  doctor: Doctor | undefined;
  defaultPatientName: string;
  defaultPatientEmail: string;
  initialReason?: string;
  onClose: () => void;
  onConfirmBooking: (params: {
    slot: Slot;
    patientName: string;
    patientEmail: string;
    reason: string;
    paymentMethod: PaymentMethod;
    paymentRef: string;
  }) => Promise<Appointment>;
  onGoToMyAppointments: () => void;
}

export function BookSlotModal({
  slot,
  doctor,
  defaultPatientName,
  defaultPatientEmail,
  initialReason = '',
  onClose,
  onConfirmBooking,
  onGoToMyAppointments,
}: BookSlotModalProps) {
  const [patientName, setPatientName] = useState(defaultPatientName);
  const [patientEmail, setPatientEmail] = useState(defaultPatientEmail);
  const [reason, setReason] = useState(initialReason);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [paymentRef, setPaymentRef] = useState('patient@upi');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiDraftError, setAiDraftError] = useState<string | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<Appointment | null>(null);

  const remainingSpots = getSlotRemainingSpots(slot);
  const maxMembers = getSlotMaxMembers(slot);

  const handleMethodChange = (nextMethod: PaymentMethod) => {
    setPaymentMethod(nextMethod);
    setPaymentRef(nextMethod === 'upi' ? 'patient@upi' : '4242');
    setErrors((prev) => {
      const next = { ...prev };
      delete next.payment_ref;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const check = validateAppointmentInput({
      slot_id: slot.id,
      reason,
      patient_name: patientName,
      patient_email: patientEmail,
      payment_method: paymentMethod,
      upi_or_card_ref: paymentRef,
    });

    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const created = await onConfirmBooking({
        slot,
        patientName: patientName.trim(),
        patientEmail: patientEmail.trim(),
        reason: reason.trim(),
        paymentMethod,
        paymentRef: paymentRef.trim(),
      });
      setConfirmedAppt(created);
    } catch (err) {
      setSubmitError(formatFirestoreFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefineReasonWithAi = async () => {
    if (reason.trim().length < 5) {
      setAiDraftError('Type a few words about your visit first, then refine with Gemini AI.');
      return;
    }
    setAiDraftError(null);
    setAiDrafting(true);
    try {
      const res = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symptoms: reason.trim(),
          doctors: doctor
            ? [{ id: doctor.id, name: doctor.name, specialty: doctor.specialty }]
            : [],
        }),
      });
      const data = (await res.json()) as {
        formattedReason?: string;
        error?: string;
      };
      if (!res.ok || !data.formattedReason) {
        setAiDraftError(data.error || 'Unable to refine reason right now.');
        return;
      }
      setReason(data.formattedReason);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.reason;
        return next;
      });
    } catch {
      setAiDraftError('Network error while calling Gemini API.');
    } finally {
      setAiDrafting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 sm:p-8 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="booking-modal-title" className="text-xl font-semibold text-slate-900">
              {confirmedAppt ? 'Payment & Appointment Confirmed' : 'Book Appointment Slot'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {doctor?.name ?? 'Clinic Physician'} · {doctor?.specialty ?? 'Consultation'} ·{' '}
              {doctor?.room ?? 'Clinic Suite'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selected slot summary */}
        <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3 text-sm">
          <div>
            <p className="font-medium text-slate-900">
              {formatDateHeading(slot.start_at)}
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-slate-700">
              {formatTimeRange(slot.start_at, slot.end_at)}
            </p>
          </div>
          <div className="text-right text-xs font-mono tabular-nums text-slate-600">
            <p>{formatDurationMinutes(slot.start_at, slot.end_at)} min</p>
            <p className="text-teal-800 font-medium">
              {remainingSpots} of {maxMembers} spots remaining
            </p>
          </div>
        </div>

        {confirmedAppt ? (
          <div className="mt-6 space-y-5">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
              <CheckCircle2
                className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-sm text-emerald-950 space-y-1.5">
                <p className="font-semibold">
                  Your slot is reserved and ₹{confirmedAppt.amount_paid} payment is confirmed.
                </p>
                <p>
                  Booking ID:{' '}
                  <span className="font-mono font-medium">{confirmedAppt.id}</span>
                </p>
                <p>
                  Payment ID:{' '}
                  <span className="font-mono font-medium">{confirmedAppt.payment_id}</span>{' '}
                  · Status: <span className="font-semibold capitalize">{confirmedAppt.payment_status}</span>
                </p>
                <p className="text-emerald-900">
                  Patient: {confirmedAppt.patient_name}
                </p>
                <p className="text-emerald-900">Reason: {confirmedAppt.reason}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              A ₹300 booking fee is required to confirm your slot and prevent fake bookings. If you cancel your appointment, the ₹300 payment will be refunded.
            </p>

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Done
              </button>
              <button
                type="button"
                onClick={onGoToMyAppointments}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                View My Appointments
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 leading-relaxed">
              A ₹{BOOKING_FEE_INR} booking fee is required to confirm your slot and prevent fake bookings. If you cancel your appointment, the ₹{BOOKING_FEE_INR} payment will be refunded.
            </div>

            <div>
              <label
                htmlFor="booking-patient-name"
                className="block text-sm font-medium text-slate-700"
              >
                Patient Full Name
              </label>
              <input
                id="booking-patient-name"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                maxLength={VALIDATION_LIMITS.PATIENT_NAME_MAX}
                placeholder="e.g., Jordan Rivera"
                className="mt-1.5 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
              {errors.patient_name && (
                <p className="mt-1 text-xs text-rose-700">{errors.patient_name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="booking-patient-email"
                className="block text-sm font-medium text-slate-700"
              >
                Contact Email
              </label>
              <input
                id="booking-patient-email"
                type="email"
                value={patientEmail}
                onChange={(e) => setPatientEmail(e.target.value)}
                maxLength={VALIDATION_LIMITS.PATIENT_EMAIL_MAX}
                placeholder="e.g., patient@example.com"
                className="mt-1.5 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
              {errors.patient_email && (
                <p className="mt-1 text-xs text-rose-700">{errors.patient_email}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="booking-reason"
                  className="block text-sm font-medium text-slate-700"
                >
                  Reason for Visit
                </label>
                <button
                  type="button"
                  onClick={handleRefineReasonWithAi}
                  disabled={aiDrafting}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-950 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{aiDrafting ? 'Formatting...' : 'Refine with Gemini AI'}</span>
                </button>
              </div>
              <textarea
                id="booking-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={VALIDATION_LIMITS.APPOINTMENT_REASON_MAX}
                placeholder="Describe symptoms, follow-up questions, or routine screening request (min 5 characters)."
                className="mt-1.5 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {errors.reason ? (
                    <span className="text-rose-700">{errors.reason}</span>
                  ) : (
                    'Shared only with your doctor and reception staff.'
                  )}
                </span>
                <span className="font-mono tabular-nums">
                  {reason.trim().length}/{VALIDATION_LIMITS.APPOINTMENT_REASON_MAX}
                </span>
              </div>
              {aiDraftError && (
                <p className="mt-1 text-xs text-rose-700">{aiDraftError}</p>
              )}
            </div>

            {/* Demo / Simulated Payment Gateway */}
            <fieldset className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-semibold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span>Demo / Simulated Payment Gateway</span>
                </legend>
                <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                  ₹{BOOKING_FEE_INR}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleMethodChange('upi')}
                  aria-pressed={paymentMethod === 'upi'}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    paymentMethod === 'upi'
                      ? 'bg-white border-teal-700 text-teal-900 shadow-sm'
                      : 'bg-white/60 border-slate-300 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>UPI (Demo)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMethodChange('card')}
                  aria-pressed={paymentMethod === 'card'}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    paymentMethod === 'card'
                      ? 'bg-white border-teal-700 text-teal-900 shadow-sm'
                      : 'bg-white/60 border-slate-300 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Card (Demo)</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="payment-ref-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  {paymentMethod === 'upi'
                    ? 'Demo UPI ID'
                    : 'Demo Card Last 4 Digits'}
                </label>
                <input
                  id="payment-ref-input"
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={paymentMethod === 'upi' ? 'patient@upi' : '4242'}
                  className="mt-1 w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                {errors.payment_ref && (
                  <p className="mt-1 text-xs text-rose-700">{errors.payment_ref}</p>
                )}
              </div>
            </fieldset>

            {submitError && (
              <p
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-800"
              >
                {submitError}
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60"
              >
                {submitting
                  ? 'Processing ₹300 Payment...'
                  : `Pay ₹${BOOKING_FEE_INR} & Confirm Booking`}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
