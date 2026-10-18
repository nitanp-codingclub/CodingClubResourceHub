import { Navbar } from "@/components/layout/Navbar";
import styles from "@/components/shared/ListPage.module.css";
import loadingStyles from "@/components/shared/Skeleton.module.css";

export default function RecentlyViewedLoading() {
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
        </div>
      </main>
    </div>
  );
}
