"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  ImageOff,
  MapPin,
  PackageOpen,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth/demoAuth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import type { ItemReport, ItemStatus, MatchRecord, ReportType } from "@/lib/types";
import styles from "./page.module.css";

type SubmissionFilter = "all" | ReportType | "active" | "resolved";

interface SubmissionResponse {
  items: ItemReport[];
  matches: OwnedMatchSummary[];
}

type OwnedMatchSummary = Pick<
  MatchRecord,
  | "id"
  | "lostItemId"
  | "foundItemId"
  | "lostItemTitle"
  | "foundItemTitle"
  | "score"
  | "confidenceLevel"
  | "matchingClues"
  | "discrepancies"
  | "reasoning"
  | "status"
  | "createdAt"
>;

function statusLabel(status: ItemStatus): string {
  if (status === "matched") return "Potential match found";
  if (status === "resolved") return "Resolved";
  return "Searching";
}

function formatSubmissionDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(new Date(timestamp));
}

export default function MySubmissionsPage() {
  const { user, firebaseReady, googleLoading, signInWithGoogle } = useAuth();
  const [items, setItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<OwnedMatchSummary[]>([]);
  const [filter, setFilter] = useState<SubmissionFilter>("all");
  const [selectedItem, setSelectedItem] = useState<ItemReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setItems([]);
    setMatches([]);
    setSelectedItem(null);
    setError(null);

    if (user.mode !== "google") {
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);
    const firebaseUser = getFirebaseAuth()?.currentUser;
    if (!firebaseUser || firebaseUser.uid !== user.id) {
      setError("Your sign-in session is not ready. Please sign in again.");
      setLoading(false);
      return () => controller.abort();
    }

    void firebaseUser
      .getIdToken()
      .then((token) =>
        fetch("/api/me/submissions", {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        })
      )
      .then(async (response) => {
        const data = (await response.json()) as
          | SubmissionResponse
          | { error?: string };
        if (!response.ok) {
          throw new Error(
            "error" in data ? data.error || "Could not load submissions." : "Could not load submissions."
          );
        }
        if (!cancelled && "items" in data) {
          setItems(data.items);
          setMatches(data.matches);
        }
      })
      .catch((fetchError: unknown) => {
        if (cancelled || (fetchError instanceof Error && fetchError.name === "AbortError")) {
          return;
        }
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Could not load your submissions."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [user.id, user.mode, reloadKey]);

  const visibleItems = useMemo(() => {
    if (filter === "lost" || filter === "found") {
      return items.filter((item) => item.type === filter);
    }
    if (filter === "active") {
      return items.filter((item) => item.status !== "resolved");
    }
    if (filter === "resolved") {
      return items.filter((item) => item.status === "resolved");
    }
    return items;
  }, [filter, items]);

  const lostCount = items.filter((item) => item.type === "lost").length;
  const foundCount = items.filter((item) => item.type === "found").length;
  const resolvedCount = items.filter((item) => item.status === "resolved").length;
  const selectedMatches = selectedItem
    ? matches.filter(
        (match) =>
          match.lostItemId === selectedItem.id ||
          match.foundItemId === selectedItem.id
      )
    : [];

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Your account</p>
          <h1 className={styles.title}>My Reports</h1>
          <p className={styles.subtitle}>
            Track and manage all your lost and found reports in one place.
          </p>
        </div>
        {user.mode === "google" && (
          <Link href="/report" className="btn btn-primary">
            <Plus size={17} />
            Report an Item
          </Link>
        )}
      </header>

      {user.mode !== "google" ? (
        <section className={`card ${styles.signInCard}`}>
          <div className={styles.signInIcon}>
            <ShieldCheck size={25} />
          </div>
          <h2>Sign in to see your reports</h2>
          <p>
            Your submissions are private to your account. Sign in with Google
            to view and track them.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={signInWithGoogle}
            disabled={!firebaseReady || googleLoading}
          >
            {googleLoading ? "Signing in..." : "Sign in with Google"}
          </button>
          {!firebaseReady && (
            <span className={styles.setupNote}>
              Google sign-in is not configured for this app yet.
            </span>
          )}
        </section>
      ) : (
        <>
          {error && (
            <div className={`alert alert-error ${styles.errorBox}`} role="alert">
              <span>{error}</span>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Try again
              </button>
            </div>
          )}

          <section className={styles.summaryGrid} aria-label="Submission summary">
            <SummaryCard
              label="Total submissions"
              count={items.length}
              icon={<PackageOpen size={19} />}
              tone="purple"
              loading={loading}
            />
            <SummaryCard
              label="Lost items"
              count={lostCount}
              icon={<Clock3 size={19} />}
              tone="amber"
              loading={loading}
            />
            <SummaryCard
              label="Found items"
              count={foundCount}
              icon={<MapPin size={19} />}
              tone="teal"
              loading={loading}
            />
            <SummaryCard
              label="Resolved items"
              count={resolvedCount}
              icon={<CheckCircle2 size={19} />}
              tone="green"
              loading={loading}
            />
          </section>

          <div className={styles.listHeader}>
            <div>
              <h2>Your reports</h2>
              <p>Only you can see the reports linked to your account.</p>
            </div>
            <div className={styles.filters} aria-label="Filter submissions">
              {(
                [
                  ["all", "All"],
                  ["lost", "Lost"],
                  ["found", "Found"],
                  ["active", "Active"],
                  ["resolved", "Resolved"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={`${styles.filterButton} ${
                    filter === value ? styles.filterButtonActive : ""
                  }`}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className={styles.submissionGrid} aria-busy="true">
              {Array.from({ length: 3 }, (_, index) => (
                <div className={`card ${styles.skeletonCard}`} key={index}>
                  <div className={styles.skeletonImage} />
                  <div className={styles.skeletonBody}>
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ))}
            </div>
          ) : !error && visibleItems.length === 0 ? (
            <section className={`card ${styles.emptyState}`}>
              <div className={styles.emptyIcon}>
                <PackageOpen size={27} />
              </div>
              <h2>
                {items.length === 0
                  ? "You haven't submitted any lost or found items yet."
                  : "No submissions in this view"}
              </h2>
              <p>
                {items.length === 0
                  ? "When you post a report, you’ll find it here along with its latest status."
                  : "Try another filter to see more of your reports."}
              </p>
              {items.length === 0 ? (
                <Link href="/report" className="btn btn-primary">
                  <Plus size={17} />
                  Report an Item
                </Link>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFilter("all")}
                >
                  Show all submissions
                </button>
              )}
            </section>
          ) : (
            <div className={styles.submissionGrid}>
              {visibleItems.map((item) => (
                <article className={`card ${styles.submissionCard}`} key={item.id}>
                  <div className={styles.cardImage}>
                    {item.imagePath ? (
                      <img src={item.imagePath} alt={item.title} />
                    ) : (
                      <div className={styles.noImage}>
                        <ImageOff size={23} />
                        <span>No photo</span>
                      </div>
                    )}
                    <span
                      className={`${styles.typeBadge} ${
                        item.type === "lost" ? styles.lostBadge : styles.foundBadge
                      }`}
                    >
                      {item.type === "lost" ? "Lost" : "Found"}
                    </span>
                  </div>
                  <div className={styles.cardBody}>
                    <div className={styles.cardTitleRow}>
                      <h3>{item.title}</h3>
                      <span
                        className={`${styles.statusBadge} ${
                          item.status === "resolved"
                            ? styles.resolvedBadge
                            : item.status === "matched"
                            ? styles.matchedBadge
                            : styles.searchingBadge
                        }`}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    <div className={styles.itemMeta}>
                      <span>{item.aiProfile?.category || "Other"}</span>
                      <span className={styles.metaDot} />
                      <span>
                        <MapPin size={13} />
                        {item.campusZone}
                      </span>
                    </div>
                    <p className={styles.submissionDate}>
                      Submitted {formatSubmissionDate(item.createdAt)}
                    </p>
                    <button
                      type="button"
                      className={styles.viewDetails}
                      onClick={() => setSelectedItem(item)}
                    >
                      View details <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {selectedItem && (
        <div
          className={styles.modalBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedItem(null);
          }}
        >
          <section
            className={styles.detailsModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="submission-details-title"
          >
            <button
              type="button"
              className={styles.closeModal}
              aria-label="Close submission details"
              onClick={() => setSelectedItem(null)}
            >
              <X size={19} />
            </button>
            {selectedItem.imagePath && (
              <img
                className={styles.modalImage}
                src={selectedItem.imagePath}
                alt={selectedItem.title}
              />
            )}
            <p className={styles.eyebrow}>
              {selectedItem.type === "lost" ? "Lost item" : "Found item"}
            </p>
            <h2 id="submission-details-title">{selectedItem.title}</h2>
            <p className={styles.modalDescription}>{selectedItem.description}</p>
            <dl className={styles.detailsList}>
              <div>
                <dt>Category</dt>
                <dd>{selectedItem.aiProfile?.category || "Other"}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{selectedItem.campusZone}</dd>
              </div>
              <div>
                <dt>Submitted</dt>
                <dd>{formatSubmissionDate(selectedItem.createdAt)}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{statusLabel(selectedItem.status)}</dd>
              </div>
            </dl>
            <div className={styles.relatedMatches}>
              <h3>Match updates</h3>
              {selectedMatches.length === 0 ? (
                <p>No possible matches have been recorded for this report yet.</p>
              ) : (
                selectedMatches.map((match) => {
                  const otherTitle =
                    selectedItem.id === match.lostItemId
                      ? match.foundItemTitle
                      : match.lostItemTitle;
                  return (
                    <div className={styles.matchUpdate} key={match.id}>
                      <strong>{otherTitle}</strong>
                      <span>
                        {match.status === "verified"
                          ? "Verified match"
                          : match.status === "verifying"
                          ? "Ownership verification in progress"
                          : match.status === "rejected"
                          ? "Not verified"
                          : `Possible match · ${match.score}%`}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  count,
  icon,
  tone,
  loading,
}: {
  label: string;
  count: number;
  icon: React.ReactNode;
  tone: "purple" | "amber" | "teal" | "green";
  loading: boolean;
}) {
  return (
    <article className={`card ${styles.summaryCard}`}>
      <span className={`${styles.summaryIcon} ${styles[tone]}`}>{icon}</span>
      <div>
        <p>{label}</p>
        {loading ? (
          <span className={styles.summarySkeleton} />
        ) : (
          <strong>{count}</strong>
        )}
      </div>
    </article>
  );
}
