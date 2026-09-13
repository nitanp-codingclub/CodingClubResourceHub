import Link from "next/link";

import { Navbar } from "@/components/layout/Navbar";

import styles from "./page.module.css";
import stateStyles from "./not-found.module.css";

export default function ResourceNotFound() {
  return <div className={styles.page}><Navbar /><main className={styles.main}><div className={stateStyles.wrapper}><span aria-hidden="true" className={stateStyles.icon}>🔍</span><h1 className={stateStyles.title}>Resource not found</h1><p className={stateStyles.description}>This resource may have been removed, or the link you followed is incorrect.</p><Link className={stateStyles.actionButton} href="/browse">Back to Browse</Link></div></main></div>;
}