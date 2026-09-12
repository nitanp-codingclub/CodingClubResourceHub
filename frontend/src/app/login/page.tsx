import { auth } from "@/auth";
import { redirect } from "next/navigation";

import styles from "./page.module.css";

export default async function LoginPage() {
  const session = await auth();

  if (session) {
    redirect("/home");
  }

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <section
          aria-labelledby="resource-hub-title"
          className={styles.loginContent}
        >
          <div aria-hidden="true" className={styles.resourceLogo}>
            RH
          </div>
          <h1 className={styles.heading} id="resource-hub-title">
            Resource Hub
          </h1>
          <p className={styles.description}>
            Sign in to access curated notes, sheets, and project resources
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
              <svg
                aria-hidden="true"
                className={styles.googleIcon}
                viewBox="0 0 24 24"
              >
                <path
                  d="M21.35 12.23c0-.78-.07-1.54-.2-2.23H12v4.22h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.38Z"
                  fill="#4285F4"
                />
                <path
                  d="M12 21.75c2.63 0 4.84-.87 6.45-2.36l-3.14-2.45c-.87.58-1.98.92-3.31.92-2.54 0-4.7-1.72-5.47-4.03H3.28v2.53A9.74 9.74 0 0 0 12 21.75Z"
                  fill="#34A853"
                />
                <path
                  d="M6.53 13.83A5.86 5.86 0 0 1 6.22 12c0-.63.11-1.24.31-1.83V7.64H3.28A9.74 9.74 0 0 0 2.25 12c0 1.57.38 3.06 1.03 4.36l3.25-2.53Z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 6.14c1.43 0 2.71.49 3.72 1.45l2.79-2.79C16.84 3.22 14.63 2.25 12 2.25a9.74 9.74 0 0 0-8.72 5.39l3.25 2.53c.77-2.31 2.93-4.03 5.47-4.03Z"
                  fill="#EA4335"
                />
              </svg>
              Sign in with Google
            </button>
          </form>

          <p className={styles.emailNote}>NIT-AP institute email required</p>

          <ul className={styles.features}>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.blue}`}
              >
                📁
              </span>
              Curated resources
            </li>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.violet}`}
              >
                🔍
              </span>
              Fast search
            </li>
            <li className={styles.feature}>
              <span
                aria-hidden="true"
                className={`${styles.featureIcon} ${styles.green}`}
              >
                ★
              </span>
              Save &amp; revisit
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
      </main>
    </div>
  );
}
