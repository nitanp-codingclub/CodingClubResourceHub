import { Bookmark, FileText, Link2, Mail, MapPin } from "lucide-react";
import type { ResourceFileType } from "@/types/resource";

type IconProps = {
  size?: number;
  className?: string;
};

export function FileTypeIcon({
  type,
  size = 17,
  className,
}: IconProps & { type: ResourceFileType | string }) {
  const Icon = type.toLowerCase() === "link" ? Link2 : FileText;
  return (
    <Icon
      aria-hidden="true"
      className={className}
      size={size}
      strokeWidth={1.8}
    />
  );
}

export function MapPinIcon({ size = 18, className }: IconProps) {
  return (
    <MapPin
      aria-hidden="true"
      className={className}
      size={size}
      strokeWidth={1.8}
    />
  );
}

export function MailIcon({ size = 18, className }: IconProps) {
  return (
    <Mail
      aria-hidden="true"
      className={className}
      size={size}
      strokeWidth={1.8}
    />
  );
}

export function BookmarkIcon({
  active,
  size = 17,
  className,
}: IconProps & { active: boolean }) {
  return (
    <Bookmark
      className={className}
      aria-hidden="true"
      fill={active ? "currentColor" : "none"}
      size={size}
      strokeWidth={1.8}
    />
  );
}

export function LinkedInIcon({ size = 16, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      height={size}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        clipRule="evenodd"
        d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

export function InstagramIcon({ size = 16, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        height="18"
        rx="5"
        ry="5"
        stroke="currentColor"
        strokeWidth="1.85"
        width="18"
        x="3"
        y="3"
      />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.85" />
      <circle cx="17.25" cy="6.75" fill="currentColor" r="1.15" />
    </svg>
  );
}
