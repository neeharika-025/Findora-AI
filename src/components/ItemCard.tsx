"use client";

import React from "react";
import { ImageOff, Lock, MapPin, User } from "lucide-react";
import type { ItemReport } from "@/lib/types";
import styles from "./ItemCard.module.css";

export function ItemCard({ item }: { item: ItemReport }) {
  return (
    <article className={`card ${styles.card}`}>
      <div className={styles.media}>
        {item.imagePath ? (
          <img
            src={item.imagePath}
            alt={item.title}
            className={styles.img}
          />
        ) : (
          <div className={styles.noImg}>
            <ImageOff size={24} />
            <span>No photo attached</span>
          </div>
        )}
        <div className={styles.topBadges}>
          <span
            className={`badge ${
              item.type === "lost" ? "badge-lost" : "badge-found"
            }`}
          >
            {item.type === "lost" ? "Lost Item" : "Found Item"}
          </span>
          <span className={styles.statusPill}>
            {item.status === "matched"
              ? "Possible match"
              : item.status === "resolved"
              ? "Returned"
              : "Open"}
          </span>
        </div>
      </div>

      <div className={styles.body}>
        <h3 className={styles.title}>{item.title}</h3>
        <p className={styles.summary}>
          {item.aiProfile?.publicSummary || item.description}
        </p>

        <div className={styles.meta}>
          <span className={styles.metaItem}>
            <MapPin size={13} />
            {item.campusZone}
          </span>
          <span className={styles.metaItem}>
            <User size={13} />
            {item.reporterName}
          </span>
        </div>

        <div className={styles.tags}>
          {item.aiProfile?.category && (
            <span className={styles.tag}>{item.aiProfile.category}</span>
          )}
          {item.aiProfile?.brandOrModel &&
            item.aiProfile.brandOrModel !== "Unknown" && (
              <span className={styles.tag}>{item.aiProfile.brandOrModel}</span>
            )}
          {(item.aiProfile?.primaryColors ?? []).slice(0, 2).map((color) => (
            <span key={color} className={styles.tag}>
              {color}
            </span>
          ))}
        </div>

        {item.type === "found" && item.hasConfidentialDetails && (
          <div className={styles.secretBanner}>
            <Lock size={13} />
            Protected by confidential finder verification
          </div>
        )}
      </div>
    </article>
  );
}
