import { Navbar } from "@/components/layout/Navbar";
import loadingStyles from "@/components/shared/Skeleton.module.css";
import localStyles from "./loading.module.css";
import styles from "./page.module.css";

export default function UploadedLoading() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={loadingStyles.skeletonHeading} />
        <div className={loadingStyles.skeletonSubheading} />
        <div className={loadingStyles.skeletonToolbar} />
        <div className={localStyles.skeletonGrid}>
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
