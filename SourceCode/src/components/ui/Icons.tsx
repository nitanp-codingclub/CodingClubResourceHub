import { FileText, Link2, Mail, MapPin, Star } from "lucide-react";
import type { ResourceFileType } from "@/types/resource";

type IconProps = {
  size?: number;
  className?: string;
};

export function FileTypeIcon({
  type,
  size = 17,
  className,
}: IconProps & { type: ResourceFileType }) {
  const Icon = type === "link" ? Link2 : FileText;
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

export function StarIcon({
  active,
  size = 17,
  className,
}: IconProps & { active: boolean }) {
  return (
    <Star
      className={className}
      aria-hidden="true"
      fill={active ? "currentColor" : "none"}
      size={size}
      strokeWidth={1.8}
    />
  );
}
