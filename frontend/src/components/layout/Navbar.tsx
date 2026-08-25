"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import styles from "./Navbar.module.css";

const navigationItems = [
  { label: "Home", href: "/home" },
  { label: "About", href: "#about" },
  { label: "Events", href: "#events" },
  { label: "Team", href: "#team" },
  { label: "Resources", href: "/browse", active: true },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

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
              className={`${styles.link} ${item.active ? styles.active : ""}`}
              href={item.href}
              key={item.label}
            >
              {item.label}
            </Link>
          ))}
        </div>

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
              className={`${styles.link} ${styles.mobileLink} ${item.active ? styles.active : ""}`}
              href={item.href}
              key={item.label}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
