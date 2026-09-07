"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import styles from "./Navbar.module.css";

const navigationItems = [
  { label: "Home", href: "/home" },
  { label: "Browse", href: "/browse" },
  { label: "Saved", href: "/saved" },
  { label: "Recently Viewed", href: "/recently-viewed" },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  function isItemActive(href: string) {
    if (pathname === href) return true;
    return href === "/browse" && pathname?.startsWith("/resource/");
  }

  return (
    <header className={styles.header}>
      <nav aria-label="Primary navigation" className={styles.nav}>
        <Link className={styles.brand} href="/home">
          <Image
            alt="Coding Club logo"
            className={styles.brandImage}
            height={30}
            src="/images/coding-club-logo.png"
            width={30}
          />
          <span className={styles.brandCopy}>
            <span className={styles.brandName}>Coding Club</span>
            <span className={styles.institute}>NIT Andhra Pradesh</span>
          </span>
        </Link>

        <div className={styles.links}>
          {navigationItems.map((item) => (
            <Link
              aria-current={isItemActive(item.href) ? "page" : undefined}
              className={`${styles.link} ${isItemActive(item.href) ? styles.active : ""}`}
              href={item.href}
              key={item.label}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <Link className={styles.createButton} href="/create">
          + Create Resource
        </Link>

        <button
          aria-expanded={menuOpen}
          aria-label={
            menuOpen ? "Close navigation menu" : "Open navigation menu"
          }
          className={styles.menuButton}
          onClick={() => setMenuOpen((isOpen) => !isOpen)}
          type="button"
        >
          {menuOpen ? "×" : "☰"}
        </button>
      </nav>

      {menuOpen && (
        <div className={styles.mobileMenu}>
          {navigationItems.map((item) => (
            <Link
              aria-current={isItemActive(item.href) ? "page" : undefined}
              className={`${styles.link} ${styles.mobileLink} ${isItemActive(item.href) ? styles.active : ""}`}
              href={item.href}
              key={item.label}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <Link
            className={styles.mobileCreateButton}
            href="/create"
            onClick={() => setMenuOpen(false)}
          >
            + Create Resource
          </Link>
        </div>
      )}
    </header>
  );
}
