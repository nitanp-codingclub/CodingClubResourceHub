import { ArrowLeft, Search } from "lucide-react";
import Link from "next/link";

import { Navbar } from "@/components/layout/Navbar";
import stateStyles from "./not-found.module.css";
import styles from "./page.module.css";

export default function ResourceNotFound() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={stateStyles.wrapper}>
          <span aria-hidden="true" className={stateStyles.icon}>
            <Search size={28} strokeWidth={1.8} />
          </span>
          <h1 className={stateStyles.title}>Resource not found</h1>
          <p className={stateStyles.description}>
            This resource may have been removed, or the link you followed is
            incorrect.
          </p>
          <Link className={stateStyles.actionButton} href="/browse">
            <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.8} />
            Back to Browse
          </Link>
        </div>
      </main>
    </div>
  );
}
