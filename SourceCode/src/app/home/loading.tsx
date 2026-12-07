import { Navbar } from "@/components/layout/Navbar";
import loadingStyles from "@/components/shared/Skeleton.module.css";
import styles from "./page.module.css";

export default function HomeLoading() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={loadingStyles.skeletonHeading} />
        <div className={loadingStyles.skeletonSubheading} />
        <div className={loadingStyles.skeletonToolbar} />

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div className={loadingStyles.skeletonHeading} />
          </div>
          <div className={styles.grid}>
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <div className={loadingStyles.skeletonHeading} />
          </div>
          <div className={styles.grid}>
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
            <div className={loadingStyles.skeletonCard} />
          </div>
        </section>
      </main>
    </div>
  );
}
