"use client";

import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";

import { ThemeToggle } from "@/components/ThemeToggle";
import styles from "./Navbar.module.css";

const navigationItems = [
  { label: "Home", href: "/home" },
  { label: "Browse", href: "/browse" },
  { label: "My Resources", href: "/uploaded" },
  { label: "Create Resource", href: "/create" },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  function isItemActive(href: string) {
    if (pathname === href) return true;
    if (href === "/uploaded" && pathname === "/my-resources") return true;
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

        <div className="flex items-center gap-3">
          <ThemeToggle className="mr-1" />
          <button
            className={styles.logoutButton}
            onClick={() => signOut({ callbackUrl: "/login" })}
            type="button"
          >
            Log out
          </button>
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
          {menuOpen ? (
            <X aria-hidden="true" size={20} />
          ) : (
            <Menu aria-hidden="true" size={20} />
          )}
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
          <button
            className={styles.mobileLogoutButton}
            onClick={() => {
              setMenuOpen(false);
              void signOut({ callbackUrl: "/login" });
            }}
            type="button"
          >
            Log out
          </button>
        </div>
      )}
    </header>
  );
}
