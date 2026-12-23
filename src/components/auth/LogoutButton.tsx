'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, LogOut } from 'lucide-react';

interface LogoutButtonProps {
  className?: string;
  compact?: boolean;
  tone?: 'light' | 'sidebar';
}

export function LogoutButton({
  className = '',
  compact = false,
  tone = 'light',
}: LogoutButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
      setLoading(false);
    }
  };

  /* WCAG 2.1 AAA: #FFFFFF on #1E3A8A = 10.36:1; #0B1F3A on #FFFFFF = 16.32:1 */
  const toneClasses =
    tone === 'sidebar'
      ? 'border-white/35 bg-[#1E3A8A] text-white hover:border-[#FBBF24] hover:bg-[#172554]'
      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--state-wrong)] hover:bg-[var(--state-wrong-soft)] hover:text-[var(--state-wrong)]';

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      aria-label="Đăng xuất"
      className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[10px] border px-3.5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${toneClasses} ${className}`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      {!compact && <span>{loading ? 'Đang thoát...' : 'Đăng xuất'}</span>}
    </button>
  );
}
