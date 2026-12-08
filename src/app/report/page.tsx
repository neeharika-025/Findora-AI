import React from "react";
import { ReportForm } from "@/components/ReportForm";
import styles from "./page.module.css";

export default function ReportPage() {
  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>Report a Lost or Found Item</h1>
        <p className={styles.sub}>
          Share a few details to help someone recognize the item. If a similar
          report is already posted, we’ll let you know.
        </p>
      </div>
      <ReportForm />
    </div>
  );
}
