import { BriefcaseBusiness, Camera } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { MailIcon, MapPinIcon } from "@/components/ui/Icons";

import styles from "./Footer.module.css";

const quickLinks = [
  { label: "Home", href: "/home" },
  { label: "Browse", href: "/browse" },
  { label: "My Resources", href: "/uploaded" },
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
              Resource Hub for NIT Andhra Pradesh&apos;s coding community — find
              and share notes, sheets, and project resources in one place.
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
                <BriefcaseBusiness
                  aria-hidden="true"
                  size={16}
                  strokeWidth={1.8}
                />
              </a>

              {/* Gmail Compose */}
              <a
                aria-label="Email the Coding Club"
                className={styles.socialButton}
                href="https://mail.google.com/mail/?view=cm&fs=1&to=coding@nitandhra.ac.in"
                rel="noreferrer noopener"
                target="_blank"
              >
                <MailIcon size={16} />
              </a>

              {/* Instagram */}
              <a
                aria-label="Coding Club on Instagram"
                className={styles.socialButton}
                href="https://www.instagram.com/codingclubnitanp"
                rel="noreferrer noopener"
                target="_blank"
              >
                <Camera aria-hidden="true" size={16} strokeWidth={1.8} />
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
              <MapPinIcon className={styles.contactIcon} />

              <span>
                NIT Andhra Pradesh
                <br />
                Tadepalligudem, West Godavari
                <br />
                Andhra Pradesh - 534101
              </span>
            </div>

            <div className={styles.contactRow}>
              <MailIcon className={styles.contactIcon} />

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
