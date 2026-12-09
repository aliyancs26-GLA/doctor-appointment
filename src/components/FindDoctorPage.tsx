import { Calendar, Search, Stethoscope, UserRound } from 'lucide-react';
import { useState } from 'react';
import { CLINIC_HERO_IMAGE } from '../data/seedData';
import type { Doctor, Slot, TriageSuggestion } from '../types/clinic';
import {
  filterDoctors,
  getDistinctSpecialties,
  getSlotRemainingSpots,
  isSlotFull,
} from '../utils/clinicRules';
import { AiVisitAssistant } from './AiVisitAssistant';

interface FindDoctorPageProps {
  doctors: Doctor[];
  slots: Slot[];
  loading: boolean;
  isSignedIn: boolean;
  onSelectDoctorSlots: (doctorId: string) => void;
  onGoToAllSlots: () => void;
  onApplyAiRecommendation: (suggestion: TriageSuggestion) => void;
}

function DoctorPortrait({ doctor }: { doctor: Doctor }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!doctor.avatarUrl || imgFailed) {
    return (
      <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
        <UserRound className="h-8 w-8 text-slate-400" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={doctor.avatarUrl}
      alt={`Portrait of ${doctor.name}, ${doctor.specialty}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
    />
  );
}

export function FindDoctorPage({
  doctors,
  slots,
  loading,
  isSignedIn,
  onSelectDoctorSlots,
  onGoToAllSlots,
  onApplyAiRecommendation,
}: FindDoctorPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('All');
  const [heroFailed, setHeroFailed] = useState(false);

  const specialties = getDistinctSpecialties(doctors);
  const filteredDoctors = filterDoctors(doctors, searchQuery, specialtyFilter);

  const openSlotCountByDoctor = new Map<string, number>();
  const openSpotsByDoctor = new Map<string, number>();
  let totalOpenSlots = 0;
  for (const slot of slots) {
    if (slot.published && !isSlotFull(slot)) {
      totalOpenSlots += 1;
      openSlotCountByDoctor.set(
        slot.doctor_id,
        (openSlotCountByDoctor.get(slot.doctor_id) ?? 0) + 1
      );
      openSpotsByDoctor.set(
        slot.doctor_id,
        (openSpotsByDoctor.get(slot.doctor_id) ?? 0) + getSlotRemainingSpots(slot)
      );
    }
  }

  return (
    <div className="space-y-10">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium tracking-wide text-teal-800">
              Serene Health Clinic · Outpatient Scheduling
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Carefully scheduled clinic visits with trusted specialists
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-2xl">
              Browse our clinic physicians, view published appointment availability in real time, and confirm or cancel your visit online without waiting on hold.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onGoToAllSlots}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Browse Open Slots
            </button>
            <a
              href="#ai-assistant-heading"
              className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Ask AI Visit Assistant
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[240px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          {!heroFailed ? (
            <img
              src={CLINIC_HERO_IMAGE}
              alt="Serene Health Clinic reception lounge with natural daylight and oak reception desk"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-teal-50">
              <Stethoscope className="h-10 w-10 text-teal-700" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Serene Health Clinic Reception
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Clinic Snapshot Strip */}
      <section
        aria-label="Clinic availability summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Physicians</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {doctors.filter((d) => d.active).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Open Time Slots</p>
          <p className="mt-1.5 text-2xl font-semibold text-teal-800 font-mono tabular-nums">
            {totalOpenSlots}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Specialties</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {specialties.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Booking Confirmation</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900">Instant</p>
        </div>
      </section>

      {/* AI Visit & Specialty Assistant */}
      <AiVisitAssistant
        doctors={doctors}
        onApplyRecommendation={onApplyAiRecommendation}
      />

      {/* Physician Directory */}
      <section aria-labelledby="directory-heading" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 id="directory-heading" className="text-2xl font-semibold text-slate-900">
              Clinic Physicians
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Select a doctor to inspect their published consultation hours.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="doctor-search" className="sr-only">
                Search doctors by name or symptom focus
              </label>
              <input
                id="doctor-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor or care focus..."
                className="w-full sm:w-64 pl-9 pr-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>
          </div>
        </div>

        {/* Specialty Filter Tabs */}
        <div
          role="group"
          aria-label="Filter physicians by specialty"
          className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit max-w-full"
        >
          {['All', ...specialties].map((spec) => {
            const active = specialtyFilter === spec;
            return (
              <button
                key={spec}
                type="button"
                onClick={() => setSpecialtyFilter(spec)}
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

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl p-6 h-44 animate-pulse"
              />
            ))}
          </div>
        ) : doctors.length === 0 && isSignedIn ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-base font-medium text-slate-900">
              Clinic directory not yet published
            </p>
            <p className="mt-1 text-sm text-slate-600 max-w-lg mx-auto">
              No doctors have been published to the shared clinic database yet. Please ask Reception staff to sign in once to publish physicians and initial open appointment slots.
            </p>
          </div>
        ) : filteredDoctors.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-base font-medium text-slate-900">
              No physicians match your current search
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Try clearing your search term or switching back to all specialties.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSpecialtyFilter('All');
              }}
              className="mt-4 px-4 py-2 text-sm font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredDoctors.map((doctor) => {
              const openCount = openSlotCountByDoctor.get(doctor.id) ?? 0;
              const openSpots = openSpotsByDoctor.get(doctor.id) ?? 0;
              return (
                <article
                  key={doctor.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="flex items-start gap-4">
                    <DoctorPortrait doctor={doctor} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold text-slate-900">
                        {doctor.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span>{doctor.specialty}</span>
                        {doctor.credentials && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{doctor.credentials}</span>
                          </>
                        )}
                        {doctor.room && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{doctor.room}</span>
                          </>
                        )}
                      </p>
                      {doctor.bio && (
                        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                          {doctor.bio}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 font-mono tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      <span>
                        {openCount} {openCount === 1 ? 'slot' : 'slots'} ({openSpots} {openSpots === 1 ? 'spot' : 'spots'})
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectDoctorSlots(doctor.id)}
                      aria-label={`View available slots for ${doctor.name}`}
                      className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      View Available Slots
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
