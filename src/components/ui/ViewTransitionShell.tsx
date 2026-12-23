'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface ViewTransitionShellProps {
  children: ReactNode;
}

/**
 * Motion Layer 3: Smooth, restrained view transition on route change.
 * Respects prefers-reduced-motion via globals.css.
 */
export function ViewTransitionShell({ children }: ViewTransitionShellProps) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="ds-view-enter">
      {children}
    </div>
  );
}
