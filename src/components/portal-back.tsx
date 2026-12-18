import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/** The portal has no sidebar on desktop, so subpages need an explicit way back. */
export function PortalBack() {
  return (
    <Link
      to="/portal"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to portal
    </Link>
  );
}
