import { Navbar } from "@/components/layout/Navbar";
import loadingStyles from "@/components/shared/Skeleton.module.css";
import styles from "./page.module.css";

export default function CreateLoading() {
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={loadingStyles.skeletonHeading} />
        <div className={loadingStyles.skeletonSubheading} />
        <div className={loadingStyles.skeletonCard} />
      </main>
    </div>
  );
}
