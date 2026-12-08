"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, LogIn, LogOut, X } from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { DEMO_PERSONAS, useAuth } from "@/lib/auth/demoAuth";
import { getDb, isFirebaseConfigured } from "@/lib/firebase/client";
import { markNotificationRead } from "@/lib/firebase/clientDb";
import type { AppNotification } from "@/lib/types";
import styles from "./Navbar.module.css";

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    firebaseReady,
    googleLoading,
    authError,
    clearAuthError,
    selectDemoPersona,
    signInWithGoogle,
    signOutGoogle,
  } = useAuth();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [openBell, setOpenBell] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const bellWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFirebaseConfigured()) return;
    const db = getDb();
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.id)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AppNotification)
          .sort((a, b) => b.createdAt - a.createdAt);
        setNotifications(list);
      },
      () => {
        setNotifications([]);
      }
    );
    return () => unsub();
  }, [user.id]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleOpenNote = async (note: AppNotification) => {
    setOpenBell(false);
    if (!note.read) {
      await markNotificationRead(note.id).catch(() => undefined);
    }
  };

  useEffect(() => {
    if (!openBell) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !bellWrapperRef.current?.contains(event.target)
      ) {
        setOpenBell(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenBell(false);
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openBell]);

  useEffect(() => {
    if (!showSignOutConfirm || signingOut) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowSignOutConfirm(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSignOutConfirm, signingOut]);

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOutGoogle();
      setShowSignOutConfirm(false);
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : "Could not sign out. Please try again."
      );
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          <img
            src="https://res.cloudinary.com/dpanvkgim/image/upload/v1796718796/lostandfound_dy2ebz.jpg"
            alt="Lost and Found"
            className={styles.brandLogo}
          />
          <span>Findora AI</span>
          <span className={styles.brandSub}>Campus Detective</span>
        </Link>

        <nav className={styles.navGroup}>
          <Link
            href="/"
            className={`${styles.navLink} ${
              pathname === "/" ? styles.navLinkActive : ""
            }`}
          >
            Home
          </Link>
          <Link
            href="/my-submissions"
            className={`${styles.navLink} ${
              pathname === "/my-submissions" ? styles.navLinkActive : ""
            }`}
          >
            My Reports
          </Link>
          <Link
            href="/report"
            className={`${styles.navLink} ${
              pathname === "/report" ? styles.navLinkActive : ""
            }`}
          >
            Report Lost / Found
          </Link>
        </nav>

        {user.mode === "demo" && (
          <div className={styles.personaBox}>
            <span className={styles.personaLabel}>Preview as</span>
            <select
              aria-label="Select demo user"
              className={styles.personaSelect}
              value={user.id}
              onChange={(e) => selectDemoPersona(e.target.value)}
            >
              {DEMO_PERSONAS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.roleLabel}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={styles.actions}>
          {user.mode === "google" && (
            <div className={styles.personaBox}>
              <span className={styles.personaLabel}>{user.name}</span>
              <button
                type="button"
                className={`btn btn-secondary ${styles.googleBtn}`}
                onClick={() => {
                  setSignOutError(null);
                  setShowSignOutConfirm(true);
                }}
              >
                <LogOut size={14} />
                Sign Out
              </button>
            </div>
          )}

          {firebaseReady && user.mode === "demo" && (
            <button
              type="button"
              className={`btn btn-secondary ${styles.googleBtn}`}
              onClick={signInWithGoogle}
              disabled={googleLoading}
              title="Optional Google Sign-In"
            >
              <LogIn size={14} />
              {googleLoading ? "Signing in..." : "Google Sign-In"}
            </button>
          )}

          <div className={styles.bellWrapper} ref={bellWrapperRef}>
            <button
              type="button"
              className={styles.bellBtn}
              aria-label="Notifications"
              aria-expanded={openBell}
              aria-haspopup="true"
              onClick={() => setOpenBell((prev) => !prev)}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className={styles.bellBadge}>{unreadCount}</span>
              )}
            </button>

            {openBell && (
              <div className={styles.dropdown}>
                <div className={styles.dropdownHeader}>
                  <span>Notifications ({user.name})</span>
                </div>
                {notifications.length === 0 ? (
                  <p className={styles.emptyNote}>
                    No alerts yet. Match and verification alerts appear here in
                    real time.
                  </p>
                ) : (
                  notifications.map((note) => {
                    const href = note.matchId ? `/matches/${note.matchId}` : "/";
                    return (
                      <Link
                        key={note.id}
                        href={href}
                        className={`${styles.noteItem} ${
                          !note.read ? styles.noteUnread : ""
                        }`}
                        onClick={() => handleOpenNote(note)}
                      >
                        <div className={styles.noteTitle}>{note.title}</div>
                        <div className={styles.noteMessage}>{note.message}</div>
                      </Link>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {authError && (
        <div className={styles.authErrorBar}>
          <div className={styles.authErrorInner}>
            <span>{authError}</span>
            <button
              type="button"
              className={styles.dismissBtn}
              onClick={clearAuthError}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {showSignOutConfirm && (
        <div
          className={styles.signOutBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !signingOut) {
              setShowSignOutConfirm(false);
            }
          }}
        >
          <section
            className={styles.signOutDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sign-out-title"
            aria-describedby="sign-out-description"
          >
            <button
              type="button"
              className={styles.signOutClose}
              aria-label="Close sign out confirmation"
              onClick={() => setShowSignOutConfirm(false)}
              disabled={signingOut}
            >
              <X size={18} />
            </button>
            <div className={styles.signOutIcon}>
              <LogOut size={27} />
            </div>
            <h2 id="sign-out-title" className={styles.signOutTitle}>
              Sign out?
            </h2>
            <p id="sign-out-description" className={styles.signOutDescription}>
              Are you sure you want to sign out of your account?
            </p>
            {signOutError && (
              <div className="alert alert-error" role="alert">
                {signOutError}
              </div>
            )}
            <div className={styles.signOutActions}>
              <button
                type="button"
                className={`btn btn-secondary ${styles.cancelSignOut}`}
                onClick={() => setShowSignOutConfirm(false)}
                disabled={signingOut}
                autoFocus
              >
                Stay signed in
              </button>
              <button
                type="button"
                className={`btn btn-primary ${styles.confirmSignOut}`}
                onClick={handleConfirmSignOut}
                disabled={signingOut}
              >
                <LogOut size={15} />
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </section>
        </div>
      )}
    </header>
  );
}
