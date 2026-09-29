import type { ResourceFileType } from "@/types/resource";

type IconProps = {
  size?: number;
  className?: string;
};

const iconProps = (size: number, className?: string) => ({
  "aria-hidden": true,
  className,
  fill: "none",
  height: size,
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  strokeWidth: 1.8,
  viewBox: "0 0 24 24",
  width: size,
});

export function FileTypeIcon({
  type,
  size = 17,
  className,
}: IconProps & { type: ResourceFileType }) {
  if (type === "link") {
    return (
      <svg {...iconProps(size, className)} aria-hidden="true">
        <path d="M10 13a5 5 0 0 0 7.07 0l1.41-1.41a5 5 0 0 0-7.07-7.07L10.6 5.33" />
        <path d="M14 11a5 5 0 0 0-7.07 0l-1.41 1.41a5 5 0 0 0 7.07 7.07l.81-.81" />
      </svg>
    );
  }

  return (
    <svg {...iconProps(size, className)} aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h6" />
    </svg>
  );
}

export function MapPinIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...iconProps(size, className)} aria-hidden="true">
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

export function MailIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...iconProps(size, className)} aria-hidden="true">
      <rect height="16" rx="2" width="20" x="2" y="4" />
      <path d="m3 6 9 7 9-7" />
    </svg>
  );
}

export function StarIcon({ active, size = 17, className }: IconProps & { active: boolean }) {
  return (
    <svg
      {...iconProps(size, className)}
      aria-hidden="true"
      fill={active ? "currentColor" : "none"}
    >
      <path d="m12 3 2.78 5.63 6.22.9-4.5 4.38 1.06 6.19L12 17.18l-5.56 2.92 1.06-6.19L3 9.53l6.22-.9L12 3Z" />
    </svg>
  );
}
