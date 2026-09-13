import Image from "next/image";
import Link from "next/link";

import styles from "./Footer.module.css";

const quickLinks = [
  { label: "Home", href: "/home" },
  { label: "Browse", href: "/browse" },
  { label: "Create Resource", href: "/create" },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.grid}>
          <div className={styles.brandColumn}>
            <div className={styles.brandRow}>
              <Image
                alt="Coding Club logo"
                className={styles.logo}
                height={34}
                src="/images/coding-club-logo.png"
                width={34}
              />

              <span className={styles.brandName}>Resource Hub</span>
            </div>

            <p className={styles.tagline}>
              Resource Hub for NIT Andhra Pradesh&apos;s coding community —
              find and share notes, sheets, and project resources in one
              place.
            </p>

            <div className={styles.socialRow}>
              {/* LinkedIn */}
              <a
                aria-label="Coding Club on LinkedIn"
                className={styles.socialButton}
                href="https://www.linkedin.com/company/codingclubnitanp/posts/"
                rel="noreferrer noopener"
                target="_blank"
              >
                <svg fill="none" height="16" viewBox="0 0 24 24" width="16">
                  <path
                    d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm7 0h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.02-3.06-1.87-3.06-1.87 0-2.16 1.46-2.16 2.96V21h-4V9Z"
                    fill="currentColor"
                  />
                </svg>
              </a>

              {/* Gmail Compose */}
              <a
                aria-label="Email the Coding Club"
                className={styles.socialButton}
                href="https://mail.google.com/mail/?view=cm&fs=1&to=coding@nitandhra.ac.in"
                rel="noreferrer noopener"
                target="_blank"
              >
                <svg fill="none" height="16" viewBox="0 0 24 24" width="16">
                  <path
                    d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1.8 2 6.86 5.72a.5.5 0 0 0 .68 0L19.2 7H4.8Z"
                    fill="currentColor"
                  />
                </svg>
              </a>

              {/* Instagram */}
              <a
                aria-label="Coding Club on Instagram"
                className={styles.socialButton}
                href="https://www.instagram.com/codingclubnitanp"
                rel="noreferrer noopener"
                target="_blank"
              >
                <svg fill="none" height="16" viewBox="0 0 24 24" width="16">
                  <path
                    d="M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Zm4 5.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm5.25-1.75a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"
                    fill="currentColor"
                  />
                </svg>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className={styles.linksColumn}>
            <h2 className={styles.columnHeading}>Quick Links</h2>

            <ul className={styles.linkList}>
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link className={styles.footerLink} href={link.href}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className={styles.contactColumn}>
            <h2 className={styles.columnHeading}>Contact</h2>

            <div className={styles.contactRow}>
              <span aria-hidden="true" className={styles.contactIcon}>
                📍
              </span>

              <span>
                NIT Andhra Pradesh
                <br />
                Tadepalligudem, West Godavari
                <br />
                Andhra Pradesh - 534101
              </span>
            </div>

            <div className={styles.contactRow}>
              <span aria-hidden="true" className={styles.contactIcon}>
                ✉️
              </span>

              {/* Gmail Compose */}
              <a
                className={styles.footerLink}
                href="https://mail.google.com/mail/?view=cm&fs=1&to=coding@nitandhra.ac.in"
                rel="noreferrer noopener"
                target="_blank"
              >
                coding@nitandhra.ac.in
              </a>
            </div>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span>
            © {year} Coding Club, NIT Andhra Pradesh. All rights reserved.
          </span>
        </div>
      </div>
    </footer>
  );
}