import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { AP_DISTRICTS } from '../data/apLocations';
import { getTranslator } from '../i18n/translations';
import {
  fetchCustomLocations,
  fetchUserProfiles,
  subscribeApprovedStorages,
} from '../services/firestoreService';
import type {
  APDistrict,
  ChilliStorage,
  FarmerProfile,
  Language,
  StorageOwnerProfile,
  UserProfile,
} from '../types';

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: ReturnType<typeof getTranslator>;
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  farmerProfile: FarmerProfile | null;
  ownerProfile: StorageOwnerProfile | null;
  isAdmin: boolean;
  adminChecking: boolean;
  refreshAdminSession: () => Promise<boolean>;
  approvedStorages: ChilliStorage[];
  storagesLoading: boolean;
  storagesError: string | null;
  districts: APDistrict[];
  refreshLocations: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  mapsQuotaExceeded: boolean;
  setMapsQuotaExceeded: (val: boolean) => void;
  firestoreUnavailable: boolean;
  setFirestoreUnavailable: (val: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('ap_chilli_lang') : null;
    return saved === 'te' ? 'te' : 'en';
  });
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [farmerProfile, setFarmerProfile] = useState<FarmerProfile | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<StorageOwnerProfile | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);
  const [approvedStorages, setApprovedStorages] = useState<ChilliStorage[]>([]);
  const [storagesLoading, setStoragesLoading] = useState(true);
  const [storagesError, setStoragesError] = useState<string | null>(null);
  const [customLocations, setCustomLocations] = useState<{
    mandals: Array<{ districtName: string; name: string }>;
    villages: Array<{ districtName: string; mandalName: string; name: string; pincode: string }>;
  }>({ mandals: [], villages: [] });
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [firestoreUnavailable, setFirestoreUnavailable] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('ap_chilli_lang', lang);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  // Listen for Tier 1 Google Maps demo quota errors and Firestore setup availability events
  useEffect(() => {
    const quotaHandler = () => setMapsQuotaExceeded(true);
    const firestoreHandler = () => setFirestoreUnavailable(true);
    window.addEventListener('gmp-quota-exceeded', quotaHandler);
    window.addEventListener('firebase-firestore-unavailable', firestoreHandler);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', quotaHandler);
      window.removeEventListener('firebase-firestore-unavailable', firestoreHandler);
    };
  }, []);

  const verifyAdminSession = useCallback(async (firebaseUser: User | null, forceRefresh: boolean): Promise<boolean> => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setIsAdminVerified(false);
      return false;
    }
    setAdminChecking(true);
    try {
      const tokenResult = await firebaseUser.getIdTokenResult(forceRefresh);
      const res = await fetch('/api/admin/verify', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${tokenResult.token}`,
        },
      });
      if (!res.ok) {
        setIsAdminVerified(false);
        return false;
      }
      const data = (await res.json()) as { ok?: boolean; isAdmin?: boolean };
      const verified = data.ok === true && data.isAdmin === true;
      setIsAdminVerified(verified);
      return verified;
    } catch {
      setIsAdminVerified(false);
      return false;
    } finally {
      setAdminChecking(false);
    }
  }, []);

  const refreshAdminSession = useCallback(async (): Promise<boolean> => {
    return verifyAdminSession(auth.currentUser, true);
  }, [verifyAdminSession]);

  const refreshProfiles = useCallback(async () => {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      setUserProfile(null);
      setFarmerProfile(null);
      setOwnerProfile(null);
      setIsAdminVerified(false);
      return;
    }
    const bundle = await fetchUserProfiles(currentUid);
    setUserProfile(bundle.userProfile);
    setFarmerProfile(bundle.farmerProfile);
    setOwnerProfile(bundle.ownerProfile);
  }, []);

  const refreshLocations = useCallback(async () => {
    const locs = await fetchCustomLocations();
    setCustomLocations(locs);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const [bundle] = await Promise.all([
          fetchUserProfiles(firebaseUser.uid),
          verifyAdminSession(firebaseUser, true),
        ]);
        setUserProfile(bundle.userProfile);
        setFarmerProfile(bundle.farmerProfile);
        setOwnerProfile(bundle.ownerProfile);
      } else {
        setUserProfile(null);
        setFarmerProfile(null);
        setOwnerProfile(null);
        setIsAdminVerified(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [verifyAdminSession]);

  useEffect(() => {
    const unsub = subscribeApprovedStorages(
      (items) => {
        setApprovedStorages(items);
        setStoragesLoading(false);
        setStoragesError(null);
      },
      () => setFirestoreUnavailable(false),
      (errMsg) => {
        setStoragesLoading(false);
        setStoragesError(errMsg);
      }
    );
    void refreshLocations();
    return unsub;
  }, [refreshLocations]);

  const districts = useMemo<APDistrict[]>(() => {
    return AP_DISTRICTS.map((dist) => {
      const mandalsCopy = dist.mandals.map((m) => ({
        name: m.name,
        villages: [...m.villages],
      }));
      for (const cm of customLocations.mandals) {
        if (cm.districtName === dist.name && !mandalsCopy.some((m) => m.name.toLowerCase() === cm.name.toLowerCase())) {
          mandalsCopy.push({ name: cm.name, villages: [] });
        }
      }
      for (const cv of customLocations.villages) {
        if (cv.districtName === dist.name) {
          let target = mandalsCopy.find((m) => m.name.toLowerCase() === cv.mandalName.toLowerCase());
          if (!target) {
            target = { name: cv.mandalName, villages: [] };
            mandalsCopy.push(target);
          }
          if (!target.villages.some((v) => v.name.toLowerCase() === cv.name.toLowerCase())) {
            target.villages.push({ name: cv.name, pincode: cv.pincode });
          }
        }
      }
      return { ...dist, mandals: mandalsCopy };
    });
  }, [customLocations]);

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return isAdminVerified;
  }, [user, isAdminVerified]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await Promise.all([refreshProfiles(), verifyAdminSession(result.user, true)]);
      return result.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setAuthError('Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in popup was closed before finishing. Click Continue with Google to try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('This preview domain is not authorized in Firebase Authentication settings.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google right now.');
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [refreshProfiles, verifyAdminSession]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const t = useMemo(() => getTranslator(language), [language]);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t,
        user,
        authReady,
        userProfile,
        farmerProfile,
        ownerProfile,
        isAdmin,
        adminChecking,
        refreshAdminSession,
        approvedStorages,
        storagesLoading,
        storagesError,
        districts,
        refreshLocations,
        refreshProfiles,
        signInWithGoogle,
        signOutUser,
        signingIn,
        authError,
        clearAuthError,
        mapsQuotaExceeded,
        setMapsQuotaExceeded,
        firestoreUnavailable,
        setFirestoreUnavailable,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
