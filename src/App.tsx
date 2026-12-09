import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { AvailableSlotsPage } from './components/AvailableSlotsPage';
import { BookSlotModal } from './components/BookSlotModal';
import { ClinicConsolePage } from './components/ClinicConsolePage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FindDoctorPage } from './components/FindDoctorPage';
import { MyAppointmentsPage } from './components/MyAppointmentsPage';
import { TopBar } from './components/TopBar';
import {
  addStaffMemberInFirestore,
  bookSlotInFirestore,
  cancelAppointmentInFirestore,
  createDoctorInFirestore,
  createSlotInFirestore,
  deleteSlotInFirestore,
  ensureUserProfileInFirestore,
  fetchAppointmentsFromFirestore,
  fetchPublicCatalogFromFirestore,
  fetchStaffMembersFromFirestore,
  formatFirestoreFriendlyError,
  getPublicShowcaseCatalog,
  resolveUserRoleInFirestore,
  seedClinicDatabaseInFirestore,
} from './lib/clinicService';
import { auth } from './lib/firebase';
import type {
  Appointment,
  ClinicState,
  PageKey,
  PaymentMethod,
  Slot,
  StaffMember,
  TriageSuggestion,
  UserRole,
} from './types/clinic';

interface AuthModalState {
  role: UserRole;
  mode?: 'signin' | 'signup';
  contextMessage?: string | null;
}

function ClinicPortal() {
  const [activePage, setActivePage] = useState<PageKey>('find-doctor');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModal, setAuthModal] = useState<AuthModalState | null>(null);

  const [firestoreRole, setFirestoreRole] = useState<UserRole>('patient');
  const [hasSeededMeta, setHasSeededMeta] = useState(false);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);

  const [clinicState, setClinicState] = useState<ClinicState>(() =>
    getPublicShowcaseCatalog()
  );
  const [dataLoading, setDataLoading] = useState(true);

  // Cross-page navigation & booking state
  const [slotDoctorFilter, setSlotDoctorFilter] = useState('all');
  const [slotSpecialtyFilter, setSlotSpecialtyFilter] = useState('All');
  const [prefilledReason, setPrefilledReason] = useState('');
  const [bookingSlot, setBookingSlot] = useState<Slot | null>(null);

  // Guard so onAuthStateChanged does not race ahead of sign-up role profile writes
  const authModalOpenRef = useRef(false);
  useEffect(() => {
    authModalOpenRef.current = Boolean(authModal);
  }, [authModal]);

  const loadFirestoreState = useCallback(async (signedUser: User | null) => {
    setDataLoading(true);
    try {
      const catalog = await fetchPublicCatalogFromFirestore();
      setHasSeededMeta(catalog.hasSeededMeta);

      if (!signedUser) {
        if (catalog.doctors.length > 0) {
          setClinicState({
            doctors: catalog.doctors,
            slots: catalog.slots,
            appointments: [],
          });
        } else {
          setClinicState(getPublicShowcaseCatalog());
        }
        return;
      }

      const role = await resolveUserRoleInFirestore(signedUser);
      setFirestoreRole(role);
      await ensureUserProfileInFirestore(signedUser, role);

      let activeDoctors = catalog.doctors;
      let activeSlots = catalog.slots;

      if (role === 'staff') {
        await seedClinicDatabaseInFirestore(signedUser);
        const refreshed = await fetchPublicCatalogFromFirestore();
        activeDoctors = refreshed.doctors;
        activeSlots = refreshed.slots;
        setHasSeededMeta(refreshed.hasSeededMeta);
      }

      const appts = await fetchAppointmentsFromFirestore(signedUser, role);
      setClinicState({
        doctors: activeDoctors,
        slots: activeSlots,
        appointments: appts,
      });

      if (role === 'staff') {
        const staffList = await fetchStaffMembersFromFirestore();
        setStaffMembers(staffList);
      } else {
        setStaffMembers([]);
      }
    } catch (error) {
      if (signedUser) {
        setClinicState({ doctors: [], slots: [], appointments: [] });
      }
      throw error;
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      // While AuthModal is mid sign-in/sign-up transaction, onAuthSuccess triggers the sync cleanly
      if (authModalOpenRef.current && nextUser) {
        return;
      }

      setAuthError(null);
      if (nextUser) {
        setClinicState({ doctors: [], slots: [], appointments: [] });
      }
      void loadFirestoreState(nextUser).catch((err) => {
        setAuthError(formatFirestoreFriendlyError(err));
      });
    });
    return unsubscribe;
  }, [loadFirestoreState]);

  const handleAuthSuccess = async (authenticatedRole: UserRole) => {
    setAuthModal(null);
    setAuthError(null);
    const current = auth.currentUser;
    if (current) {
      try {
        await loadFirestoreState(current);
        if (authenticatedRole === 'staff') {
          setActivePage('clinic-console');
        }
      } catch (err) {
        setAuthError(formatFirestoreFriendlyError(err));
      }
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setFirestoreRole('patient');
      setStaffMembers([]);
      setBookingSlot(null);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign out right now.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSelectDoctorSlots = (doctorId: string) => {
    setSlotDoctorFilter(doctorId);
    setSlotSpecialtyFilter('All');
    setActivePage('available-slots');
  };

  const handleApplyAiRecommendation = (suggestion: TriageSuggestion) => {
    if (suggestion.suggestedDoctorId) {
      setSlotDoctorFilter(suggestion.suggestedDoctorId);
      setSlotSpecialtyFilter('All');
    } else if (suggestion.recommendedSpecialty) {
      setSlotDoctorFilter('all');
      setSlotSpecialtyFilter(suggestion.recommendedSpecialty);
    }
    setPrefilledReason(suggestion.formattedReason);
    setActivePage('available-slots');
  };

  const handleBookSlotClick = (slot: Slot) => {
    setAuthError(null);
    if (!user) {
      setAuthModal({
        role: 'patient',
        mode: 'signin',
        contextMessage:
          'Patient Sign In is required to reserve a slot and pay the refundable ₹300 booking fee.',
      });
      return;
    }
    if (firestoreRole !== 'patient') {
      setAuthError(
        'You are currently signed in as Clinic Staff. Please sign out and sign in with a Patient account to book a slot.'
      );
      return;
    }
    setBookingSlot(slot);
  };

  const handleConfirmBooking = async (params: {
    slot: Slot;
    patientName: string;
    patientEmail: string;
    reason: string;
    paymentMethod: PaymentMethod;
    paymentRef: string;
  }): Promise<Appointment> => {
    if (!user || firestoreRole !== 'patient') {
      throw new Error('Please sign in with a Patient account to confirm booking.');
    }
    const created = await bookSlotInFirestore({
      slot: params.slot,
      patientId: user.uid,
      patientName: params.patientName,
      patientEmail: params.patientEmail,
      reason: params.reason,
      paymentMethod: params.paymentMethod,
      paymentRef: params.paymentRef,
    });
    await loadFirestoreState(user);
    return created;
  };

  const handleCancelAppointment = async (appointment: Appointment) => {
    if (!user) {
      throw new Error('Please sign in to cancel an appointment.');
    }
    await cancelAppointmentInFirestore(appointment);
    await loadFirestoreState(user);
  };

  const handleAddDoctor = async (input: {
    name: string;
    specialty: string;
    credentials?: string;
    room?: string;
    bio?: string;
  }) => {
    if (!user || firestoreRole !== 'staff') {
      throw new Error('Clinic Staff sign-in required.');
    }
    await createDoctorInFirestore(input);
    await loadFirestoreState(user);
  };

  const handleAddSlot = async (input: {
    doctor_id: string;
    start_at: string;
    end_at: string;
    max_members: number;
  }) => {
    if (!user || firestoreRole !== 'staff') {
      throw new Error('Clinic Staff sign-in required.');
    }
    await createSlotInFirestore(input, clinicState.slots);
    await loadFirestoreState(user);
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!user || firestoreRole !== 'staff') {
      throw new Error('Clinic Staff sign-in required.');
    }
    await deleteSlotInFirestore(slotId);
    await loadFirestoreState(user);
  };

  const handleSeedDatabase = async () => {
    if (!user || firestoreRole !== 'staff') return;
    await seedClinicDatabaseInFirestore(user);
    await loadFirestoreState(user);
  };

  const handleAddStaffMember = async (input: {
    uid: string;
    email: string;
    name: string;
  }) => {
    if (!user || firestoreRole !== 'staff') return;
    await addStaffMemberInFirestore({
      uid: input.uid,
      email: input.email,
      name: input.name,
      addedByUid: user.uid,
    });
    await loadFirestoreState(user);
  };

  const myAppointments = useMemo(() => {
    if (!user) return [];
    return clinicState.appointments.filter((a) => a.patient_id === user.uid);
  }, [clinicState.appointments, user]);

  const bookingDoctor = bookingSlot
    ? clinicState.doctors.find((d) => d.id === bookingSlot.doctor_id)
    : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activePage={activePage}
        onNavigate={setActivePage}
        user={user}
        userRole={firestoreRole}
        authLoading={authLoading || !authReady}
        onOpenAuth={(role) => setAuthModal({ role, mode: 'signin' })}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {authError && (
          <div
            role="alert"
            className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-4 text-sm text-rose-900"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-xs font-medium underline underline-offset-2 shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {activePage === 'find-doctor' && (
          <FindDoctorPage
            doctors={clinicState.doctors}
            slots={clinicState.slots}
            loading={dataLoading}
            isSignedIn={Boolean(user)}
            onSelectDoctorSlots={handleSelectDoctorSlots}
            onGoToAllSlots={() => {
              setSlotDoctorFilter('all');
              setSlotSpecialtyFilter('All');
              setActivePage('available-slots');
            }}
            onApplyAiRecommendation={handleApplyAiRecommendation}
          />
        )}

        {activePage === 'available-slots' && (
          <AvailableSlotsPage
            doctors={clinicState.doctors}
            slots={clinicState.slots}
            appointments={myAppointments}
            currentUserId={user?.uid ?? null}
            selectedDoctorId={slotDoctorFilter}
            selectedSpecialty={slotSpecialtyFilter}
            prefilledReason={prefilledReason}
            isSignedIn={Boolean(user)}
            onChangeDoctorId={setSlotDoctorFilter}
            onChangeSpecialty={setSlotSpecialtyFilter}
            onClearPrefilledReason={() => setPrefilledReason('')}
            onBookSlotClick={handleBookSlotClick}
            onApplyAiRecommendation={handleApplyAiRecommendation}
          />
        )}

        {activePage === 'my-appointments' && (
          <MyAppointmentsPage
            appointments={myAppointments}
            doctors={clinicState.doctors}
            slots={clinicState.slots}
            isSignedIn={Boolean(user)}
            userRole={firestoreRole}
            onCancelAppointment={handleCancelAppointment}
            onBrowseSlots={() => setActivePage('available-slots')}
            onOpenPatientAuth={() => setAuthModal({ role: 'patient', mode: 'signin' })}
          />
        )}

        {activePage === 'clinic-console' && (
          <ClinicConsolePage
            doctors={clinicState.doctors}
            slots={clinicState.slots}
            appointments={clinicState.appointments}
            staffMembers={staffMembers}
            isSignedIn={Boolean(user)}
            firestoreRole={firestoreRole}
            hasSeededMeta={hasSeededMeta}
            onSeedDatabase={handleSeedDatabase}
            onAddDoctor={handleAddDoctor}
            onAddSlot={handleAddSlot}
            onDeleteSlot={handleDeleteSlot}
            onCancelAppointment={handleCancelAppointment}
            onAddStaffMember={handleAddStaffMember}
            onOpenClinicAuth={() => setAuthModal({ role: 'staff', mode: 'signin' })}
            onGoToFindDoctor={() => setActivePage('find-doctor')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p>Serene Health Clinic · Outpatient Appointment Booking Portal</p>
          <span>
            {user
              ? `Signed in (${firestoreRole === 'staff' ? 'Clinic Staff' : 'Patient'}): ${user.email}`
              : 'Browse doctors & slots · Sign in as Patient to book (₹300 refundable fee)'}
          </span>
        </div>
      </footer>

      {authModal && (
        <AuthModal
          initialRole={authModal.role}
          initialMode={authModal.mode}
          contextMessage={authModal.contextMessage}
          onClose={() => setAuthModal(null)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}

      {bookingSlot && user && firestoreRole === 'patient' && (
        <BookSlotModal
          slot={bookingSlot}
          doctor={bookingDoctor}
          defaultPatientName={
            user.displayName?.trim() ||
            user.email?.split('@')[0] ||
            'Clinic Patient'
          }
          defaultPatientEmail={user.email?.trim() ?? ''}
          initialReason={prefilledReason}
          onClose={() => setBookingSlot(null)}
          onConfirmBooking={handleConfirmBooking}
          onGoToMyAppointments={() => {
            setBookingSlot(null);
            setPrefilledReason('');
            setActivePage('my-appointments');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicPortal />
    </ErrorBoundary>
  );
}
