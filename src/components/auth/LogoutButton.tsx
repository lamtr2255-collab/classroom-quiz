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

  /* WCAG 2.1 AA: #FFFFFF on #465047 = 8.43:1; #34443B on #FFFFFF = 10.31:1 */
  const toneClasses =
    tone === 'sidebar'
      ? 'border-white/40 bg-[#465047] text-white hover:border-[#FDE8D3] hover:bg-[#34443B]'
      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--color-dusty)] hover:bg-[var(--color-peach)]';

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
