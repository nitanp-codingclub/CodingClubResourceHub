type InputProps = {
  placeholder?: string;
  ariaLabel?: string;
};

export function Input({ placeholder, ariaLabel }: InputProps) {
  return <input placeholder={placeholder} aria-label={ariaLabel} />;
}
