import { AlertCircle } from "lucide-react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstagramIcon, LinkedInIcon, MailIcon } from "@/components/ui/Icons";

import styles from "./page.module.css";

function getAuthErrorMessage(rawError?: string | string[]): string | null {
  const code = Array.isArray(rawError) ? rawError[0] : rawError;
  if (!code) return null;

  switch (code) {
    case "AccessDenied":
      return "Sign-in was denied. You can only log in with a verified @student.nitandhra.ac.in mail ID.";
    case "OAuthSignin":
    case "OAuthCallbackError":
    case "OAuthAccountNotLinked":
      return "Unable to complete Google sign-in. Please try again.";
    default:
      return "Authentication failed. Please sign in with your NIT Andhra Pradesh student mail ID.";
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
  const year = new Date().getFullYear();

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <div className={styles.brand}>
            <Image
              alt="Coding Club logo"
              className={styles.brandIcon}
              height={36}
              src="/images/coding-club-logo.png"
              width={36}
            />
            <div className={styles.brandCopy}>
              <span className={styles.brandName}>Coding Club</span>
              <span className={styles.brandSubtitle}>NIT Andhra Pradesh</span>
            </div>
          </div>

          <ThemeToggle />
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.container}>
          <section aria-labelledby="resource-hub-title" className={styles.card}>
            <div className={styles.cardHeader}>
              <h1 className={styles.heading} id="resource-hub-title">
                Sign in to Resource Hub
              </h1>
              <p className={styles.description}>
                Notes, practice sheets, and study links shared by NIT Andhra
                Pradesh students.
              </p>
            </div>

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
                <svg
                  aria-hidden="true"
                  className={styles.googleIcon}
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M21.8 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.48Z"
                    fill="currentColor"
                  />
                  <path
                    d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
                    fill="currentColor"
                  />
                  <path
                    d="M6.28 13.74A6 6 0 0 1 5.97 12c0-.6.11-1.19.31-1.74V7.62H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.21-2.64Z"
                    fill="currentColor"
                  />
                  <path
                    d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.75 2 12 2a10 10 0 0 0-9.13 5.62l3.41 2.64C7.09 7.85 9.34 6.05 12 6.05Z"
                    fill="currentColor"
                  />
                </svg>
                Continue with Google
              </button>
            </form>

            <div className={styles.cardFooter}>
              <p className={styles.emailNote}>
                You can only log in with your NIT Andhra Pradesh (
                <span className={styles.emailDomain}>
                  @student.nitandhra.ac.in
                </span>
                ) mail ID.
              </p>
            </div>
          </section>
        </div>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerTop}>
            <div className={styles.footerHelp}>
              <span>Having trouble signing in? Contact </span>
              <a
                className={styles.footerEmail}
                href="https://mail.google.com/mail/?view=cm&fs=1&to=coding@nitandhra.ac.in"
                rel="noreferrer noopener"
                target="_blank"
              >
                coding@nitandhra.ac.in
              </a>
            </div>

            <div className={styles.socialRow}>
              <a
                aria-label="Coding Club on LinkedIn"
                className={styles.socialButton}
                href="https://www.linkedin.com/company/codingclubnitanp/posts/"
                rel="noreferrer noopener"
                target="_blank"
              >
                <LinkedInIcon size={17} />
              </a>
              <a
                aria-label="Email the Coding Club"
                className={styles.socialButton}
                href="https://mail.google.com/mail/?view=cm&fs=1&to=coding@nitandhra.ac.in"
                rel="noreferrer noopener"
                target="_blank"
              >
                <MailIcon size={16} />
              </a>
              <a
                aria-label="Coding Club on Instagram"
                className={styles.socialButton}
                href="https://www.instagram.com/codingclubnitanp"
                rel="noreferrer noopener"
                target="_blank"
              >
                <InstagramIcon size={16} />
              </a>
            </div>
          </div>

          <div className={styles.copyrightBar}>
            © {year} Coding Club, NIT Andhra Pradesh. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
