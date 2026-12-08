"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ShieldCheck, ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth/demoAuth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import type { AgentTraceStep, VerificationRecord } from "@/lib/types";
import styles from "./VerificationPanel.module.css";

interface Props {
  matchId: string;
  initialVerification: VerificationRecord | null;
  onUpdated: (verification: VerificationRecord, trace: AgentTraceStep[]) => void;
}

export function VerificationPanel({
  matchId,
  initialVerification,
  onUpdated,
}: Props) {
  const { user } = useAuth();
  const [verification, setVerification] = useState<VerificationRecord | null>(
    initialVerification
  );
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getRequestHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (user.mode === "google") {
      const firebaseUser = getFirebaseAuth()?.currentUser;
      if (!firebaseUser || firebaseUser.uid !== user.id) {
        throw new Error("Your sign-in session is not ready. Please sign in again.");
      }
      headers.Authorization = `Bearer ${await firebaseUser.getIdToken()}`;
    }
    return headers;
  };

  useEffect(() => {
    setVerification(initialVerification);
    setAnswers({});
    setError(null);
  }, [initialVerification, user.id]);

  const handleStartChallenge = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: await getRequestHeaders(),
        body: JSON.stringify({
          action: "start",
          matchId,
          claimantId: user.id,
          claimantName: user.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start verification.");
      setVerification(data.verification);
      if (data.trace) onUpdated(data.verification, [data.trace]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verification) return;
    setError(null);
    setLoading(true);
    try {
      const payloadAnswers = verification.questions.map((q) => ({
        questionId: q.id,
        answer: answers[q.id] ?? "",
      }));

      const res = await fetch("/api/verify", {
        method: "POST",
        headers: await getRequestHeaders(),
        body: JSON.stringify({
          action: "submit",
          matchId,
          claimantId: user.id,
          answers: payloadAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification submit failed.");
      setVerification(data.verification);
      onUpdated(data.verification, data.trace ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={`card ${styles.panel}`}>
      <div className={styles.header}>
        <h2 className={styles.title}>
          <ShieldCheck size={19} />
          Confirm ownership
        </h2>
        {verification?.usedFinderSecret && (
          <span className="badge badge-found">
            Extra details provided by finder
          </span>
        )}
      </div>

      {!verification ? (
        <div>
          <p style={{ fontSize: 14, color: "var(--text-muted)", marginTop: 0 }}>
            Answer a few questions about the item. The finder added private
            details to help make sure it goes to the right person.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleStartChallenge}
            disabled={loading}
          >
            {loading
              ? "Preparing questions..."
              : "Answer ownership questions"}
          </button>
        </div>
      ) : verification.verdict ? (
        <div>
          <div
            className={`alert ${
              verification.verdict === "verified"
                ? "alert-success"
                : verification.verdict === "needs_review"
                ? "alert-warning"
                : "alert-error"
            }`}
          >
            <strong style={{ textTransform: "capitalize" }}>
              {verification.verdict.replace("_", " ")}
            </strong>{" "}
            ({verification.confidence ?? 0}% confidence) —{" "}
            {verification.reasoning}
          </div>

          {verification.verdict === "verified" &&
            verification.unlockedContact && (
              <div className={styles.unlockedBox}>
                <h3 className={styles.unlockedTitle}>
                  <CheckCircle2 size={17} />
                  Pickup & Contact Details Unlocked
                </h3>
                <p style={{ margin: "0 0 6px", fontSize: 14 }}>
                  <strong>Pickup Location:</strong>{" "}
                  {verification.unlockedContact.pickupLocation}
                </p>
                <p style={{ margin: 0, fontSize: 14 }}>
                  <strong>Finder Contact:</strong>{" "}
                  {verification.unlockedContact.contactInfo}
                </p>
              </div>
            )}

          {verification.verdict !== "verified" && (
            <div
              style={{
                marginTop: 12,
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                color: "var(--text-muted)",
              }}
            >
              <ShieldAlert size={15} />
              Confidential finder details remain hidden because ownership was
              not fully verified.
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmitAnswers}>
          {verification.questions.map((q, idx) => (
            <div key={q.id} className={styles.questionBox}>
              <label className={styles.questionLabel} htmlFor={`q-${q.id}`}>
                {idx + 1}. {q.question}
              </label>
              <input
                id={`q-${q.id}`}
                required
                className={styles.input}
                placeholder="Enter your answer..."
                value={answers[q.id] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
              />
            </div>
          ))}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
          >
            {loading ? "Evaluating Ownership Proof..." : "Submit Answers"}
          </button>
        </form>
      )}

      {error && (
        <div className="alert alert-error" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}
    </section>
  );
}
