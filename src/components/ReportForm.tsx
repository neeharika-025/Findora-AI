"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Lock,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAuth } from "@/lib/auth/demoAuth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import {
  CAMPUS_ZONES,
  type AgentTraceStep,
  type ItemReport,
  type MatchRecord,
  type ReportType,
  type VisionProfile,
} from "@/lib/types";
import styles from "./ReportForm.module.css";

const AGENT_LABELS: Record<AgentTraceStep["agent"], string> = {
  "Vision Analyst": "Photo review",
  "Detective Matcher": "Finding possible matches",
  "Guardian Verifier": "Ownership check",
  "Concierge Notifier": "Sending updates",
};

export function ReportForm() {
  const { user } = useAuth();

  const [type, setType] = useState<ReportType>("lost");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [campusZone, setCampusZone] = useState<string>(CAMPUS_ZONES[0]);
  const [eventTime, setEventTime] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Finder-only confidential verification fields
  const [privateDetails, setPrivateDetails] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [contactInfo, setContactInfo] = useState("");

  const [visionProfile, setVisionProfile] = useState<VisionProfile | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [submittedItem, setSubmittedItem] = useState<ItemReport | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [trace, setTrace] = useState<AgentTraceStep[]>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setImageFile(file);
    setVisionProfile(null);
    setError(null);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const handleAnalyzePreview = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("title", title);
      fd.append("description", description);
      fd.append("campusZone", campusZone);
      if (imageFile) {
        fd.append("image", imageFile);
      }

      const res = await fetch("/api/analyze", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Analysis failed.");
      }

      setVisionProfile(data.profile);
      setTrace([data.trace]);
      if (!title.trim() && data.profile.itemName) {
        setTitle(data.profile.itemName);
      }
      if (!description.trim() && data.profile.publicSummary) {
        setDescription(data.profile.publicSummary);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze image.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setSubmittedItem(null);
    setMatches([]);

    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("reporterId", user.id);
      fd.append("reporterName", user.name);
      fd.append("reporterEmail", user.email);
      fd.append("title", title);
      fd.append("description", description);
      fd.append("campusZone", campusZone);
      fd.append("eventTime", eventTime);
      if (imageFile) {
        fd.append("image", imageFile);
      }
      if (visionProfile) {
        fd.append("precomputedVision", JSON.stringify(visionProfile));
      }
      if (type === "found") {
        fd.append("privateDetails", privateDetails);
        fd.append("pickupLocation", pickupLocation);
        fd.append("contactInfo", contactInfo || user.email);
      }

      const headers: Record<string, string> = {};
      if (user.mode === "google") {
        const firebaseUser = getFirebaseAuth()?.currentUser;
        if (!firebaseUser) {
          throw new Error("Your sign-in session expired. Please sign in again.");
        }
        headers.Authorization = `Bearer ${await firebaseUser.getIdToken()}`;
      }

      const res = await fetch("/api/reports", {
        method: "POST",
        headers,
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit report.");
      }

      setSubmittedItem(data.item);
      setMatches(data.matches ?? []);
      setTrace(data.trace ?? []);
      setVisionProfile(data.item.aiProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      <form className={`card ${styles.panel}`} onSubmit={handleSubmit}>
        <div className={styles.modeTabs}>
          <button
            type="button"
            className={`${styles.modeBtn} ${
              type === "lost" ? styles.modeBtnLostActive : ""
            }`}
            onClick={() => setType("lost")}
          >
            I Lost an Item
          </button>
          <button
            type="button"
            className={`${styles.modeBtn} ${
              type === "found" ? styles.modeBtnFoundActive : ""
            }`}
            onClick={() => setType("found")}
          >
            I Found an Item
          </button>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="item-photo">
            Add a photo <span className={styles.optional}>(optional)</span>
          </label>
          <div className={styles.uploadBox}>
            <input
              id="item-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileChange}
            />
            {previewUrl && (
              <div>
                <img
                  src={previewUrl}
                  alt="Preview"
                  className={styles.previewImg}
                />
              </div>
            )}
            <div className={styles.analyzeRow}>
              <span className={styles.hint}>
                <Upload size={12} style={{ verticalAlign: "middle" }} /> A clear
                photo can help someone recognize the item.
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAnalyzePreview}
                disabled={analyzing || (!imageFile && !description.trim())}
              >
                <Sparkles size={15} />
                {analyzing ? "Looking at your photo..." : "Suggest details"}
              </button>
            </div>
            {error && (
              <div
                className="alert alert-error"
                style={{ marginTop: 12, textAlign: "left" }}
              >
                {error}
              </div>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="item-title">
            Item Title
          </label>
          <input
            id="item-title"
            className={styles.input}
            placeholder={type === "lost" ? "e.g. Blue backpack" : "e.g. Found set of keys"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="item-desc">
            Public Description
          </label>
          <textarea
            id="item-desc"
            className={styles.textarea}
            placeholder="Share a few details that could help identify it."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="campus-zone">
              {type === "lost" ? "Where did you last see it?" : "Where did you find it?"}
            </label>
            <select
              id="campus-zone"
              className={styles.select}
              value={campusZone}
              onChange={(e) => setCampusZone(e.target.value)}
            >
              {CAMPUS_ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="event-time">
              {type === "lost" ? "When did you lose it?" : "When did you find it?"}
            </label>
            <input
              id="event-time"
              type="datetime-local"
              className={styles.input}
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
            />
          </div>
        </div>

        {type === "found" && (
          <div className={styles.secretSection}>
            <h3 className={styles.secretTitle}>
              <Lock size={15} />
              Confidential Verification Details (Finder Only)
            </h3>
            <p className={styles.secretSub}>
              Add a detail only the real owner would know. We’ll use it to check
              ownership, and won’t show it on the public listing.
            </p>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="private-details">
                What private detail can confirm it belongs to someone?
              </label>
              <textarea
                id="private-details"
                className={styles.textarea}
                placeholder="For example, initials on the inside or a unique keychain"
                value={privateDetails}
                onChange={(e) => setPrivateDetails(e.target.value)}
              />
            </div>

            <div className={styles.row}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="pickup-loc">
                  Where can the owner pick it up?
                </label>
                <input
                  id="pickup-loc"
                  className={styles.input}
                  placeholder="e.g. Library help desk"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="contact-info">
                  How can the owner contact you?
                </label>
                <input
                  id="contact-info"
                  className={styles.input}
                  placeholder="Your email or phone number"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <div style={{ marginTop: 16 }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: "100%" }}
          >
            {submitting
              ? "Posting your report..."
              : `Submit ${type === "lost" ? "Lost" : "Found"} Report`}
          </button>
        </div>
      </form>

      <aside className={styles.sidebar}>
        <div className={`card ${styles.sideCard}`}>
          <h3 className={styles.sideTitle}>
            <Sparkles size={16} />
            Photo details
          </h3>
          {visionProfile ? (
            <div className={styles.kvList}>
              <div className={styles.kvRow}>
                <span className={styles.kvKey}>Category</span>
                <span>{visionProfile.category}</span>
              </div>
              <div className={styles.kvRow}>
                <span className={styles.kvKey}>Item</span>
                <span>{visionProfile.itemName}</span>
              </div>
              <div className={styles.kvRow}>
                <span className={styles.kvKey}>Brand / Model</span>
                <span>{visionProfile.brandOrModel}</span>
              </div>
              <div className={styles.kvRow}>
                <span className={styles.kvKey}>Colors</span>
                <span>{visionProfile.primaryColors.join(", ") || "—"}</span>
              </div>
              <div className={styles.kvRow}>
                <span className={styles.kvKey}>Condition</span>
                <span>{visionProfile.visibleCondition}</span>
              </div>
              <div>
                <span className={styles.kvKey}>Summary:</span>
                <p style={{ margin: "4px 0 0", color: "var(--text-muted)" }}>
                  {visionProfile.publicSummary}
                </p>
              </div>
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
              Add a photo and choose <strong>Suggest details</strong>, or
              submit your report as is.
            </p>
          )}
        </div>

        <div className={`card ${styles.sideCard}`}>
          <h3 className={styles.sideTitle}>
            <Bot size={16} />
            What happens next
          </h3>
          {trace.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
              We’ll check for similar reports and let both people know if we
              find a possible match.
            </p>
          ) : (
            <div className={styles.traceList}>
              {trace.map((step, i) => (
                <div key={`${step.agent}-${i}`} className={styles.traceItem}>
                  <div className={styles.traceHeader}>
                    <span>{AGENT_LABELS[step.agent]}</span>
                    <span>{step.durationMs}ms</span>
                  </div>
                  <div>{step.summary}</div>
                </div>
              ))}
            </div>
          )}

          {submittedItem && (
            <div style={{ marginTop: 14 }}>
              <div className="alert alert-success">
                Your report has been posted.
              </div>
              {matches.length > 0 ? (
                matches.map((m) => (
                  <div key={m.id} className={styles.matchResultCard}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {m.score}% Match Found!
                    </div>
                    <p
                      style={{
                        margin: "4px 0 10px",
                        fontSize: 12,
                        color: "var(--text-muted)",
                      }}
                    >
                      {m.reasoning}
                    </p>
                    <Link
                      href={`/matches/${m.id}`}
                      className="btn btn-primary"
                      style={{ width: "100%" }}
                    >
                      Open Match Detective
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                ))
              ) : (
                <div style={{ marginTop: 10 }}>
                  <Link
                    href="/"
                    className="btn btn-secondary"
                    style={{ width: "100%" }}
                  >
                    View Live Feed
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
