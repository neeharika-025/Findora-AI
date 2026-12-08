"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Backpack,
  ChevronDown,
  KeyRound,
  MapPin,
  PlusCircle,
  Radar,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { collection, onSnapshot } from "firebase/firestore";
import { getDb, isFirebaseConfigured } from "@/lib/firebase/client";
import { ItemCard } from "@/components/ItemCard";
import {
  CAMPUS_ZONES,
  ITEM_CATEGORIES,
  type ItemReport,
  type ItemStatus,
  type MatchRecord,
  type ReportType,
} from "@/lib/types";
import styles from "./page.module.css";

interface HealthStatus {
  geminiConfigured: boolean;
  firebaseConfigured: boolean;
}

function getMatchStatusLabel(status: MatchRecord["status"]): string {
  const labels: Record<MatchRecord["status"], string> = {
    pending: "Waiting for review",
    verifying: "Ownership check",
    verified: "Confirmed",
    rejected: "Not a match",
  };
  return labels[status];
}

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function HomePage() {
  const [items, setItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | ReportType>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [campusZoneFilter, setCampusZoneFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ItemStatus>("all");
  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "event-newest" | "title"
  >("newest");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [photosOnly, setPhotosOnly] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => undefined);

    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    const db = getDb();
    const unsubItems = onSnapshot(
      collection(db, "items"),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ItemReport)
          .sort((a, b) => b.createdAt - a.createdAt);
        setItems(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    const unsubMatches = onSnapshot(
      collection(db, "matches"),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MatchRecord)
          .sort((a, b) => b.createdAt - a.createdAt);
        setMatches(list);
      },
      () => undefined
    );

    return () => {
      unsubItems();
      unsubMatches();
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (
        categoryFilter !== "all" &&
        item.aiProfile?.category !== categoryFilter
      ) {
        return false;
      }
      if (campusZoneFilter !== "all" && item.campusZone !== campusZoneFilter) {
        return false;
      }
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (photosOnly && !item.imagePath) return false;

      const eventDate = item.eventTime?.slice(0, 10) ?? "";
      if (dateFrom && (!eventDate || eventDate < dateFrom)) return false;
      if (dateTo && (!eventDate || eventDate > dateTo)) return false;

      if (!q) return true;
      const hay = [
        item.title,
        item.description,
        item.campusZone,
        item.aiProfile?.category,
        item.aiProfile?.brandOrModel,
        ...(item.aiProfile?.visualTags ?? []),
        ...(item.aiProfile?.primaryColors ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    return filtered.sort((a, b) => {
      if (sortBy === "oldest") return a.createdAt - b.createdAt;
      if (sortBy === "event-newest") {
        return b.eventTime.localeCompare(a.eventTime);
      }
      if (sortBy === "title") return a.title.localeCompare(b.title);
      return b.createdAt - a.createdAt;
    });
  }, [
    items,
    typeFilter,
    categoryFilter,
    campusZoneFilter,
    statusFilter,
    sortBy,
    search,
    dateFrom,
    dateTo,
    photosOnly,
  ]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    typeFilter !== "all" ||
    categoryFilter !== "all" ||
    campusZoneFilter !== "all" ||
    statusFilter !== "all" ||
    sortBy !== "newest" ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    photosOnly;

  const clearFilters = () => {
    setTypeFilter("all");
    setCategoryFilter("all");
    setCampusZoneFilter("all");
    setStatusFilter("all");
    setSortBy("newest");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setPhotosOnly(false);
  };

  return (
    <div>
      <section className={`card ${styles.hero}`}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>
            <MapPin size={14} /> Your campus lost &amp; found
          </p>
          <h1 className={styles.heroTitle}>
            Lost something?
            <span>Let’s find it.</span>
          </h1>
          <p className={styles.heroSub}>
            Browse recent reports or tell the campus community what you’ve lost
            or found. We’ll help connect the right people.
          </p>
          <div className={styles.heroActions}>
            <Link href="/report" className="btn btn-primary">
              <PlusCircle size={16} />
              Post a lost or found item
            </Link>
          </div>
        </div>
        <div className={styles.heroArtwork} aria-hidden="true">
          <span className={styles.artLabel}>THE CAMPUS COMMUNITY BOARD</span>
          <div className={styles.artRoute} />
          <div className={`${styles.artItem} ${styles.artLost}`}>
            <KeyRound size={32} />
            <span>LOST</span>
          </div>
          <div className={`${styles.artItem} ${styles.artFound}`}>
            <Backpack size={34} />
            <span>FOUND</span>
          </div>
          <span className={styles.artFooter}>
            <MapPin size={13} /> A little help goes a long way
          </span>
        </div>
      </section>

      {health && (!health.geminiConfigured || !health.firebaseConfigured) && (
        <div className="alert alert-warning" style={{ marginBottom: 18 }}>
          <strong>A quick setup is still needed.</strong> The site owner needs
          to finish connecting some services before all features are available.
        </div>
      )}

      {health && (
        <div className={styles.statusBar}>
          <span
            className={`badge ${
              health.geminiConfigured ? "badge-found" : "badge-danger"
            }`}
          >
            AI item matching:{" "}
            {health.geminiConfigured
              ? "Ready"
              : "Needs setup"}
          </span>
          <span
            className={`badge ${
              health.firebaseConfigured ? "badge-found" : "badge-danger"
            }`}
          >
            Live reports:{" "}
            {health.firebaseConfigured ? "Connected" : "Needs setup"}
          </span>
          <span className="badge badge-primary">
            Photo uploads: Available
          </span>
        </div>
      )}

      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>
          <Radar size={18} />
          Possible matches ({matches.length})
        </h2>
      </div>

      {matches.length === 0 ? (
        <div className={`card ${styles.emptyCard}`}>
          No possible matches yet. When a lost and found report look alike,
          they’ll appear here for review.
        </div>
      ) : (
        <div className={styles.matchesGrid}>
          {matches.map((match) => (
            <div key={match.id} className={`card ${styles.matchCard}`}>
              <div className={styles.matchTop}>
                <span className={styles.matchScore}>
                  {match.score}% Match Confidence
                </span>
                <span
                  className={`badge ${
                    match.status === "verified"
                      ? "badge-found"
                      : match.status === "rejected"
                      ? "badge-danger"
                      : "badge-primary"
                  }`}
                >
                  {getMatchStatusLabel(match.status)}
                </span>
              </div>

              <div className={styles.matchTitles}>
                Lost: {match.lostItemTitle} <br />
                Found: {match.foundItemTitle}
              </div>

              <div className={styles.clueChips}>
                {match.matchingClues.slice(0, 3).map((clue) => (
                  <span key={clue} className={styles.clueChip}>
                    {clue}
                  </span>
                ))}
              </div>

              <Link href={`/matches/${match.id}`} className="btn btn-secondary">
                Review this possible match
                <ArrowRight size={15} />
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>
            <Sparkles size={18} />
            Recent campus reports
          </h2>
          <p className={styles.sectionDescription}>
            Search and filter reports to find the item you’re looking for.
          </p>
        </div>
        <span className={styles.resultCount}>
          {filteredItems.length} {filteredItems.length === 1 ? "report" : "reports"}
        </span>
      </div>

      <section className={`card ${styles.filterPanel}`} aria-label="Report filters">
        <label className={styles.fieldLabel} htmlFor="report-search">
          Search reports
        </label>
        <div className={styles.searchRow}>
          <div className={styles.searchField}>
            <Search size={17} aria-hidden="true" />
            <input
              id="report-search"
              type="search"
              placeholder="Try “blue backpack” or “Main Library”"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {hasActiveFilters && (
            <button type="button" className={styles.clearButton} onClick={clearFilters}>
              <RotateCcw size={15} />
              Clear filters
            </button>
          )}
        </div>

        <div className={styles.filterGrid}>
          <label className={styles.filterField}>
            <span className={styles.fieldLabel}>Report type</span>
            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | ReportType)
              }
            >
              <option value="all">All reports</option>
              <option value="lost">Lost items</option>
              <option value="found">Found items</option>
            </select>
          </label>

          <label className={styles.filterField}>
            <span className={styles.fieldLabel}>Category</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All categories</option>
              {ITEM_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category === "Accessories / Glasses"
                    ? "Accessories"
                    : category === "Other"
                    ? "Others"
                    : category}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.filterField}>
            <span className={styles.fieldLabel}>Sort by</span>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as
                    | "newest"
                    | "oldest"
                    | "event-newest"
                    | "title"
                )
              }
            >
              <option value="newest">Recently posted</option>
              <option value="oldest">Oldest posted</option>
              <option value="event-newest">When it happened</option>
              <option value="title">Item name (A–Z)</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          className={styles.advancedToggle}
          aria-expanded={showMoreFilters}
          onClick={() => setShowMoreFilters((open) => !open)}
        >
          <span>
            <SlidersHorizontal size={16} />
            More filters
          </span>
          <ChevronDown
            size={17}
            className={showMoreFilters ? styles.chevronOpen : ""}
          />
        </button>

        {showMoreFilters && (
          <div className={styles.advancedFilters}>
            <div className={styles.filterGrid}>
              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>Campus location</span>
                <select
                  value={campusZoneFilter}
                  onChange={(e) => setCampusZoneFilter(e.target.value)}
                >
                  <option value="all">All locations</option>
                  {CAMPUS_ZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>Report status</span>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | ItemStatus)
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="open">Still looking</option>
                  <option value="matched">Possible match found</option>
                  <option value="resolved">Item returned</option>
                </select>
              </label>

              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>From date</span>
                <input
                  type="date"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>

              <label className={styles.filterField}>
                <span className={styles.fieldLabel}>To date</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>
            </div>

            <div className={styles.advancedFooter}>
              <div className={styles.quickDates}>
                <button
                  type="button"
                  className={styles.quickDateButton}
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 6);
                    setDateFrom(formatDateInput(from));
                    setDateTo(formatDateInput(today));
                  }}
                >
                  Last 7 days
                </button>
                <button
                  type="button"
                  className={styles.quickDateButton}
                  onClick={() => {
                    const today = new Date();
                    const from = new Date(today);
                    from.setDate(today.getDate() - 29);
                    setDateFrom(formatDateInput(from));
                    setDateTo(formatDateInput(today));
                  }}
                >
                  Last 30 days
                </button>
              </div>
              <label className={styles.photoCheckbox}>
                <input
                  type="checkbox"
                  checked={photosOnly}
                  onChange={(e) => setPhotosOnly(e.target.checked)}
                />
                Only show reports with photos
              </label>
            </div>
          </div>
        )}
      </section>

      {loading ? (
        <div
          className={styles.itemsGrid}
          role="status"
          aria-busy="true"
          aria-label="Loading reports"
        >
          {Array.from({ length: 6 }, (_, index) => (
            <div className={`card ${styles.skeletonCard}`} key={index}>
              <div className={styles.skeletonImage} />
              <div className={styles.skeletonBody}>
                <div className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
                <div className={styles.skeletonLine} />
                <div className={`${styles.skeletonLine} ${styles.skeletonMedium}`} />
                <div className={`${styles.skeletonLine} ${styles.skeletonTiny}`} />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className={`card ${styles.emptyCard}`}>
          {items.length > 0 ? (
            <>
              No reports match these filters.
              <button
                type="button"
                className={styles.emptyAction}
                onClick={clearFilters}
              >
                Clear filters
              </button>
            </>
          ) : (
            <>
              No campus reports yet.{" "}
              <Link
                href="/report"
                style={{ color: "var(--primary)", fontWeight: 700 }}
              >
                Post the first report
              </Link>
              .
            </>
          )}
        </div>
      ) : (
        <div className={styles.itemsGrid}>
          {filteredItems.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
