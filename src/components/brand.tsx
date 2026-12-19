type LogoVariant = 'primary' | 'stacked' | 'symbol' | 'wordmark' | 'monogram';
type LogoTone = 'light' | 'dark';

/** SchoolOS lockup from the brand library. The wordmark is a separate asset
 * from the symbol, so a rename only swaps the file and the config constant. */
export function BrandLogo({
  variant = 'primary',
  tone = 'light',
  className,
  alt = 'SchoolOS',
}: {
  variant?: LogoVariant;
  tone?: LogoTone;
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src={`/brand/logo/schoolos-${variant}-${tone}.svg`}
      alt={alt}
      className={className}
    />
  );
}

/** App header/sidebar lockup. */
export function AppHeaderLogo({ className = 'h-7 w-auto' }: { className?: string }) {
  return (
    <img
      src="/brand/product/schoolos-app-header-light.svg"
      alt="SchoolOS"
      className={className}
    />
  );
}

/** A tenant school's crest, or the neutral placeholder when it has none. */
export function SchoolCrest({
  name,
  logoUrl,
  className = 'size-12',
}: {
  name?: string | null;
  logoUrl?: string | null;
  className?: string;
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name ? `${name} logo` : 'School logo'}
        className={`${className} object-contain`}
      />
    );
  }
  return (
    <img
      src="/brand/product/school-crest-placeholder.svg"
      alt={name ? `${name} crest placeholder` : 'School crest placeholder'}
      className={className}
    />
  );
}
