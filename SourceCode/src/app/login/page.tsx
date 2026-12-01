import {
  FileText,
  LockKeyhole,
  LogIn,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

import styles from "./page.module.css";

export default async function LoginPage() {
  const session = await auth();

  if (session?.user?.id) {
    redirect("/home");
  }

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.brandRow}>
          <Image
            alt="Coding Club logo"
            className={styles.brandIcon}
            height={42}
            src="/images/coding-club-logo.png"
            width={42}
          />
          <div>
            <div className={styles.brandNameRow}>
              <span className={styles.brandName}>Coding Club</span>
              <span aria-hidden="true" className={styles.statusDot} />
            </div>
            <span className={styles.brandSubtitle}>NIT Andhra Pradesh</span>
          </div>
        </div>

        <span className={styles.portalBadge}>
          <LockKeyhole aria-hidden="true" size={13} strokeWidth={1.8} />
          Campus Academic Portal
        </span>
      </header>

      <main className={styles.main}>
        <section aria-labelledby="resource-hub-title" className={styles.card}>
          <div aria-hidden="true" className={styles.resourceLogo}>
            RH
          </div>
          <h1 className={styles.heading} id="resource-hub-title">
            Welcome to Resource Hub
          </h1>
          <p className={styles.description}>
            Sign in to access curated notes, cheatsheets, and project resources
            shared by the Coding Club community.
          </p>

          <form
            action={async () => {
              "use server";
              const { signIn } = await import("@/auth");
              await signIn("google");
            }}
          >
            <button className={styles.googleButton} type="submit">
              <LogIn
                aria-hidden="true"
                className={styles.googleIcon}
                size={18}
                strokeWidth={1.8}
              />
              Sign in with Google
            </button>
          </form>

          <p className={styles.emailNote}>
            <ShieldCheck
              aria-hidden="true"
              className={styles.emailIcon}
              size={15}
              strokeWidth={1.6}
            />
            NIT-AP student email required (
            <span className={styles.emailDomain}>@student.nitandhra.ac.in</span>
            )
          </p>

          <div className={styles.sectionLabelRow}>Platform features</div>

          <ul className={styles.features}>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.blue}`}
              >
                <FileText aria-hidden="true" size={18} strokeWidth={1.8} />
              </span>
              <span className={styles.featureLabel}>Curated resources</span>
            </li>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.magenta}`}
              >
                <Search aria-hidden="true" size={18} strokeWidth={1.8} />
              </span>
              <span className={styles.featureLabel}>Fast search</span>
            </li>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.green}`}
              >
                <Star aria-hidden="true" size={18} strokeWidth={1.8} />
              </span>
              <span className={styles.featureLabel}>Save &amp; revisit</span>
            </li>
          </ul>

          <p className={styles.agreement}>
            By continuing, you agree to the Coding Club&apos;s{" "}
            <a className={styles.guidelines} href="#community-guidelines">
              community guidelines
            </a>{" "}
            for the Resource Hub.
          </p>
        </section>

        <p className={styles.copyright}>
          © {new Date().getFullYear()} Coding Club • National Institute of
          Technology Andhra Pradesh
        </p>
      </main>
    </div>
  );
}
