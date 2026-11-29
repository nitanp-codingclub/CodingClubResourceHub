import { Navbar } from "@/components/layout/Navbar";
import loadingStyles from "./loading.module.css";
import styles from "./page.module.css";

export default function ResourceLoading() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={loadingStyles.skeletonBreadcrumb} />
        <div className={loadingStyles.skeletonTitle} />
        <div className={loadingStyles.skeletonMeta} />
        <div className={styles.layout}>
          <div className={styles.mainColumn}>
            <div
              className={loadingStyles.skeletonBlock}
              style={{ height: 160 }}
            />
            <div
              className={loadingStyles.skeletonBlock}
              style={{ height: 340 }}
            />
          </div>
          <div className={styles.sidebar}>
            <div
              className={loadingStyles.skeletonBlock}
              style={{ height: 140 }}
            />
            <div
              className={loadingStyles.skeletonBlock}
              style={{ height: 100 }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
