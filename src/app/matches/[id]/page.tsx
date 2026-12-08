"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Bot } from "lucide-react";
import { useAuth } from "@/lib/auth/demoAuth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { ItemCard } from "@/components/ItemCard";
import { VerificationPanel } from "@/components/VerificationPanel";
import type {
  AgentTraceStep,
  ItemReport,
  MatchRecord,
  VerificationRecord,
} from "@/lib/types";
import styles from "./page.module.css";

function getMatchStatusLabel(status: MatchRecord["status"]): string {
  const labels: Record<MatchRecord["status"], string> = {
    pending: "Waiting for review",
    verifying: "Ownership check",
    verified: "Confirmed",
    rejected: "Not a match",
  };
  return labels[status];
}

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [lostItem, setLostItem] = useState<ItemReport | null>(null);
  const [foundItem, setFoundItem] = useState<ItemReport | null>(null);
  const [verification, setVerification] = useState<VerificationRecord | null>(
    null
  );
  const [trace, setTrace] = useState<AgentTraceStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const loadMatch = async () => {
      try {
        const headers: Record<string, string> = {};
        if (user.mode === "google") {
          const firebaseUser = getFirebaseAuth()?.currentUser;
          if (!firebaseUser || firebaseUser.uid !== user.id) {
            throw new Error("Your sign-in session is not ready. Please sign in again.");
          }
          headers.Authorization = `Bearer ${await firebaseUser.getIdToken()}`;
        }
        const query =
          user.mode === "demo"
            ? `?claimantId=${encodeURIComponent(user.id)}`
            : "";
        const res = await fetch(`/api/matches/${params.id}${query}`, {
          headers,
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load match.");
        if (cancelled) return;
        setMatch(data.match);
        setLostItem(data.lostItem);
        setFoundItem(data.foundItem);
        setVerification(data.verification ?? null);
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) return;
        setError(err instanceof Error ? err.message : "Failed to load match.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadMatch();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [params.id, user.id, user.mode]);

  if (loading) {
    return <div className="card" style={{ padding: 24 }}>Loading match case...</div>;
  }

  if (error || !match) {
    return (
      <div>
        <Link href="/" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to Feed
        </Link>
        <div className="alert alert-error" style={{ marginTop: 14 }}>
          {error || "Match not found."}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className={styles.topBar}>
        <Link href="/" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to Live Feed
        </Link>
        <span className="badge badge-primary">
          Active Persona: {user.name}
        </span>
      </div>

      <section className={`card ${styles.summaryCard}`}>
        <div className={styles.scoreRow}>
          <h1 className={styles.scoreTitle}>
            Possible match — {match.score}% match
          </h1>
          <span
            className={`badge ${
              match.status === "verified"
                ? "badge-found"
                : match.status === "rejected"
                ? "badge-danger"
                : "badge-primary"
            }`}
          >
            Status: {getMatchStatusLabel(match.status)}
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
          {match.reasoning}
        </p>

        <div className={styles.clueRow}>
          <div className={styles.listBox}>
            <h3 className={styles.listTitle}>What looks similar</h3>
            {match.matchingClues.length > 0 ? (
              <ul className={styles.ul}>
                {match.matchingClues.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <span>None listed.</span>
            )}
          </div>

          <div className={styles.listBox}>
            <h3 className={styles.listTitle}>Things to double-check</h3>
            {match.discrepancies.length > 0 ? (
              <ul className={styles.ul}>
                {match.discrepancies.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            ) : (
              <span>No major discrepancies flagged.</span>
            )}
          </div>
        </div>
      </section>

      <div className={styles.columns}>
        <div>
          <h2 style={{ fontSize: 15, margin: "0 0 10px" }}>Item reported lost</h2>
          {lostItem && <ItemCard item={lostItem} />}
        </div>
        <div>
          <h2 style={{ fontSize: 15, margin: "0 0 10px" }}>Item reported found</h2>
          {foundItem && <ItemCard item={foundItem} />}
        </div>
      </div>

      <VerificationPanel
        matchId={match.id}
        initialVerification={verification}
        onUpdated={(updatedVerif, newTrace) => {
          setVerification(updatedVerif);
          if (updatedVerif.verdict === "verified") {
            setMatch((prev) => (prev ? { ...prev, status: "verified" } : prev));
          } else if (updatedVerif.verdict === "rejected") {
            setMatch((prev) => (prev ? { ...prev, status: "rejected" } : prev));
          }
          setTrace((prev) => [...prev, ...newTrace]);
        }}
      />

      {trace.length > 0 && (
        <section className={`card ${styles.traceCard}`}>
          <h3 style={{ margin: 0, fontSize: 15, display: "flex", gap: 8, alignItems: "center" }}>
            <Bot size={16} /> Ownership check updates
          </h3>
          {trace.map((step, i) => (
            <div key={`${step.agent}-${i}`} className={styles.traceItem}>
              <strong>{step.agent}</strong> ({step.durationMs}ms):{" "}
              {step.summary}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
