'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, BookMarked, Home, QrCode } from 'lucide-react';

const STUDENT_TABS = [
  {
    href: '/student',
    label: 'Trang chủ',
    icon: Home,
    exact: true,
  },
  {
    href: '/student/join',
    label: 'Vào lớp',
    icon: QrCode,
    exact: false,
  },
  {
    href: '/student/progress',
    label: 'Tiến độ',
    icon: BarChart3,
    exact: false,
  },
  {
    href: '/student/mistakes',
    label: 'Câu sai',
    icon: BookMarked,
    exact: false,
  },
] as const;

interface StudentNavProps {
  variant: 'desktop' | 'mobile';
}

export function StudentNav({ variant }: StudentNavProps) {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  if (variant === 'mobile') {
    return (
      <nav
        aria-label="Thanh điều hướng nhanh Học viên"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-strong)] bg-[var(--bg-surface)] md:hidden"
      >
        <div className="grid grid-cols-4 px-1.5 py-1.5">
          {STUDENT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isActive(tab.href, tab.exact);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--color-mint)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav aria-label="Điều hướng Học viên" className="hidden items-center gap-1 md:flex">
      {STUDENT_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = isActive(tab.href, tab.exact);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-[10px] px-3.5 py-2 text-sm font-semibold transition-colors ${
              active
                ? 'bg-[var(--color-mint)] text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
