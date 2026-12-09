import { CheckCircle2, Clock, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Appointment, Doctor, Slot, TriageSuggestion } from '../types/clinic';
import {
  filterSlots,
  formatDateHeading,
  formatDurationMinutes,
  formatTimeRange,
  getDistinctSpecialties,
  getSlotBookedCount,
  getSlotMaxMembers,
  getSlotRemainingSpots,
  hasPatientConfirmedBooking,
  isSlotFull,
} from '../utils/clinicRules';
import { AiVisitAssistant } from './AiVisitAssistant';

interface AvailableSlotsPageProps {
  doctors: Doctor[];
  slots: Slot[];
  appointments: Appointment[];
  currentUserId: string | null;
  selectedDoctorId: string;
  selectedSpecialty: string;
  prefilledReason: string;
  isSignedIn: boolean;
  onChangeDoctorId: (doctorId: string) => void;
  onChangeSpecialty: (specialty: string) => void;
  onClearPrefilledReason: () => void;
  onBookSlotClick: (slot: Slot) => void;
  onApplyAiRecommendation: (suggestion: TriageSuggestion) => void;
}

export function AvailableSlotsPage({
  doctors,
  slots,
  appointments,
  currentUserId,
  selectedDoctorId,
  selectedSpecialty,
  prefilledReason,
  isSignedIn,
  onChangeDoctorId,
  onChangeSpecialty,
  onClearPrefilledReason,
  onBookSlotClick,
  onApplyAiRecommendation,
}: AvailableSlotsPageProps) {
  const [dateFilter, setDateFilter] = useState('all');
  const [includeFull, setIncludeFull] = useState(false);

  const doctorMap = useMemo(
    () => new Map(doctors.map((d) => [d.id, d])),
    [doctors]
  );

  const specialties = useMemo(() => getDistinctSpecialties(doctors), [doctors]);

  const distinctDates = useMemo(() => {
    const keys = new Set<string>();
    for (const s of slots) {
      if (s.published) {
        keys.add(s.start_at.slice(0, 10));
      }
    }
    return Array.from(keys).sort();
  }, [slots]);

  const visibleSlots = useMemo(
    () =>
      filterSlots(slots, doctors, {
        doctorId: selectedDoctorId,
        specialty: selectedSpecialty,
        dateKey: dateFilter,
        includeFull,
      }),
    [slots, doctors, selectedDoctorId, selectedSpecialty, dateFilter, includeFull]
  );

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const slot of visibleSlots) {
      const key = slot.start_at.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(slot);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [visibleSlots]);

  const resetFilters = () => {
    onChangeDoctorId('all');
    onChangeSpecialty('All');
    setDateFilter('all');
    setIncludeFull(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Available Appointment Slots
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Select an open slot with remaining member spots. A refundable ₹300 booking fee confirms your spot.
          </p>
        </div>

        <p className="text-sm font-mono tabular-nums text-slate-700">
          Showing {visibleSlots.length}{' '}
          {visibleSlots.length === 1 ? 'slot' : 'slots'}
        </p>
      </div>

      {prefilledReason && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div>
            <p className="font-medium text-teal-950">
              AI-drafted visit reason ready for your booking
            </p>
            <p className="mt-0.5 text-teal-900">{prefilledReason}</p>
          </div>
          <button
            type="button"
            onClick={onClearPrefilledReason}
            className="text-xs font-medium text-teal-900 underline underline-offset-2 self-start sm:self-center whitespace-nowrap"
          >
            Clear Draft
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <section
        aria-label="Filter available slots"
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="slot-doctor-filter"
              className="block text-xs font-medium text-slate-600"
            >
              Physician
            </label>
            <select
              id="slot-doctor-filter"
              value={selectedDoctorId}
              onChange={(e) => onChangeDoctorId(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="all">All Clinic Physicians</option>
              {doctors
                .filter((d) => d.active)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="slot-date-filter"
              className="block text-xs font-medium text-slate-600"
            >
              Date
            </label>
            <select
              id="slot-date-filter"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="mt-1.5 w-full px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <option value="all">All Upcoming Dates</option>
              {distinctDates.map((dateKey) => (
                <option key={dateKey} value={dateKey}>
                  {formatDateHeading(`${dateKey}T09:00:00Z`)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <label className="inline-flex items-center gap-2.5 py-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeFull}
                onChange={(e) => setIncludeFull(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Include full slots</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div
            role="group"
            aria-label="Filter slots by specialty"
            className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg"
          >
            {['All', ...specialties].map((spec) => {
              const active = selectedSpecialty === spec;
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() => onChangeSpecialty(spec)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {spec}
                </button>
              );
            })}
          </div>

          {(selectedDoctorId !== 'all' ||
            selectedSpecialty !== 'All' ||
            dateFilter !== 'all' ||
            includeFull) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Reset all filters
            </button>
          )}
        </div>
      </section>

      {/* Slot Groups */}
      {slots.length === 0 && isSignedIn ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-medium text-slate-900">
            No published clinic slots available yet
          </p>
          <p className="mt-1 text-sm text-slate-600 max-w-lg mx-auto">
            Clinic Reception staff has not published appointment slots yet. Sign in via Clinic Sign In / Sign Up to publish physicians and open slots.
          </p>
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-medium text-slate-900">
            No open slots match these filters
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Try viewing all dates, toggling full slots, or switching specialties.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            Show All Open Slots
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByDate.map(([dateKey, daySlots]) => (
            <section key={dateKey} className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                {formatDateHeading(`${dateKey}T09:00:00Z`)}
              </h2>

              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
                {daySlots.map((slot) => {
                  const doc = doctorMap.get(slot.doctor_id);
                  const duration = formatDurationMinutes(slot.start_at, slot.end_at);
                  const maxMembers = getSlotMaxMembers(slot);
                  const bookedCount = getSlotBookedCount(slot);
                  const remaining = getSlotRemainingSpots(slot);
                  const full = isSlotFull(slot);
                  const alreadyBooked = hasPatientConfirmedBooking(
                    appointments,
                    slot.id,
                    currentUserId
                  );
                  const disabled = full || alreadyBooked;

                  return (
                    <div
                      key={slot.id}
                      className="p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-8 min-w-0">
                        <div className="shrink-0">
                          <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                            {formatTimeRange(slot.start_at, slot.end_at)}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-slate-500">
                            {duration} min
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {doc?.name ?? 'Clinic Physician'}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span>{doc?.specialty ?? 'General Consultation'}</span>
                            {doc?.room && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span>{doc.room}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-4 sm:gap-5 shrink-0">
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                          {full ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
                              <Clock className="h-4 w-4 text-rose-600" aria-hidden="true" />
                              <span>
                                Full ({bookedCount} / {maxMembers})
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                              <Users className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                              <span>
                                {remaining} of {maxMembers} spots remaining
                              </span>
                            </span>
                          )}
                        </div>

                        {alreadyBooked ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-lg">
                            <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                            <span>Already Booked</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onBookSlotClick(slot)}
                            aria-label={`Book slot with ${doc?.name ?? 'doctor'} at ${formatTimeRange(slot.start_at, slot.end_at)}`}
                            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                              disabled
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-teal-700 text-white hover:bg-teal-800'
                            }`}
                          >
                            {full ? 'Full' : 'Book Slot'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <AiVisitAssistant
        doctors={doctors}
        compact
        onApplyRecommendation={onApplyAiRecommendation}
      />
    </div>
  );
}
