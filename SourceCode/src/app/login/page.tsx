import {
  AlertCircle,
  Bookmark,
  FileText,
  LockKeyhole,
  LogIn,
  Search,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

import styles from "./page.module.css";

function getAuthErrorMessage(rawError?: string | string[]): string | null {
  const code = Array.isArray(rawError) ? rawError[0] : rawError;
  if (!code) return null;

  switch (code) {
    case "AccessDenied":
      return "Sign-in was denied. Only verified @student.nitandhra.ac.in Google accounts are permitted.";
    case "OAuthSignin":
    case "OAuthCallbackError":
    case "OAuthAccountNotLinked":
      return "Unable to complete Google sign-in. Please try again.";
    default:
      return "Authentication failed. Please sign in with your NIT Andhra Pradesh student account.";
  }
}

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth();

  if (session?.user?.id) {
    redirect("/home");
  }

  const resolvedSearchParams = await searchParams;
  const authErrorMessage = getAuthErrorMessage(resolvedSearchParams?.error);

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

          {authErrorMessage && (
            <div className={styles.authError} role="alert">
              <AlertCircle
                aria-hidden="true"
                className={styles.authErrorIcon}
                size={16}
                strokeWidth={1.8}
              />
              <span>{authErrorMessage}</span>
            </div>
          )}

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
                <Bookmark aria-hidden="true" size={18} strokeWidth={1.8} />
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

        <section
          aria-labelledby="community-guidelines-heading"
          className={styles.guidelinesCard}
          id="community-guidelines"
        >
          <h2
            className={styles.guidelinesTitle}
            id="community-guidelines-heading"
          >
            Community Guidelines
          </h2>
          <ul className={styles.guidelinesList}>
            <li>
              Share academic notes, practice sheets, and study references only
              with fellow NIT Andhra Pradesh students.
            </li>
            <li>
              Do not upload unauthorized copyrighted textbooks, active exam
              materials, malware, or misleading external links.
            </li>
            <li>
              Use clear titles and accurate topic tags, and credit original
              authors where applicable.
            </li>
          </ul>
        </section>

        <p className={styles.copyright}>
          © {new Date().getFullYear()} Coding Club • National Institute of
          Technology Andhra Pradesh
        </p>
      </main>
    </div>
  );
}
