"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import {
  getFirebaseAuth,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase/client";
import { DEMO_PERSONA_IDS } from "./demoUsers";

export interface ActiveUser {
  id: string;
  name: string;
  email: string;
  roleLabel: string;
  mode: "demo" | "google";
}

export const DEMO_PERSONAS: ActiveUser[] = [
  {
    id: DEMO_PERSONA_IDS[0],
    name: "Alex Rivera",
    email: "alex.rivera@campus.edu",
    roleLabel: "Student (Lost Item)",
    mode: "demo",
  },
  {
    id: DEMO_PERSONA_IDS[1],
    name: "Maya Patel",
    email: "maya.patel@campus.edu",
    roleLabel: "Student (Finder)",
    mode: "demo",
  },
  {
    id: DEMO_PERSONA_IDS[2],
    name: "Hackathon Judge",
    email: "judge@gdg-campus.dev",
    roleLabel: "Judge / Reviewer",
    mode: "demo",
  },
];

const STORAGE_KEY = "findora_demo_user_id";

interface AuthContextValue {
  user: ActiveUser;
  firebaseReady: boolean;
  googleLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  selectDemoPersona: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (
    code === "auth/configuration-not-found" ||
    code === "auth/operation-not-allowed"
  ) {
    return "Google Sign-In is not enabled in Firebase Console yet (Authentication -> Sign-in method -> Enable Google). You can use the Demo User switcher right away.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized in Firebase Console (Authentication -> Settings -> Authorized domains). Use localhost or Demo Users.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Google Sign-In popup was closed before finishing.";
  }
  return err instanceof Error ? err.message : "Google Sign-In failed.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ActiveUser>(DEMO_PERSONAS[0]);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const firebaseReady = isFirebaseConfigured();

  useEffect(() => {
    const savedId = window.localStorage.getItem(STORAGE_KEY);
    if (savedId) {
      const found = DEMO_PERSONAS.find((p) => p.id === savedId);
      if (found) setUser(found);
    }

    const auth = getFirebaseAuth();
    if (!auth) return;

    getRedirectResult(auth).catch((err) => {
      if (err) setAuthError(formatFirebaseAuthError(err));
    });

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setAuthError(null);
        setUser({
          id: fbUser.uid,
          name: fbUser.displayName || "Campus User",
          email: fbUser.email || "student@campus.edu",
          roleLabel: "Google Account",
          mode: "google",
        });
      }
    });
    return () => unsub();
  }, []);

  const clearAuthError = () => setAuthError(null);

  const selectDemoPersona = (id: string) => {
    setAuthError(null);
    const found = DEMO_PERSONAS.find((p) => p.id === id) ?? DEMO_PERSONAS[0];
    window.localStorage.setItem(STORAGE_KEY, found.id);
    setUser(found);
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError("Firebase is not configured yet. Use Demo Personas for now.");
      return;
    }
    try {
      setGoogleLoading(true);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (code === "auth/popup-blocked") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const signOutGoogle = async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth);
    }
    selectDemoPersona(DEMO_PERSONAS[0].id);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseReady,
        googleLoading,
        authError,
        clearAuthError,
        selectDemoPersona,
        signInWithGoogle,
        signOutGoogle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
