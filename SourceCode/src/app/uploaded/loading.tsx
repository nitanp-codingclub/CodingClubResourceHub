import { Navbar } from "@/components/layout/Navbar";

import styles from "./page.module.css";
import loadingStyles from "./loading.module.css";

export default function UploadedLoading() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={loadingStyles.skeletonHeading} />
        <div className={loadingStyles.skeletonSubheading} />
        <div className={loadingStyles.skeletonToolbar} />
        <div className={loadingStyles.skeletonGrid}>
          <div className={loadingStyles.skeletonCard} />
          <div className={loadingStyles.skeletonCard} />
          <div className={loadingStyles.skeletonCard} />
          <div className={loadingStyles.skeletonCard} />
          <div className={loadingStyles.skeletonCard} />
          <div className={loadingStyles.skeletonCard} />
        </div>
      </main>
    </div>
  );
}
