'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Database, LayoutDashboard, Users } from 'lucide-react';

const TEACHER_NAV_ITEMS = [
  {
    href: '/teacher',
    label: 'Tổng quan',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: '/teacher/questions',
    label: 'Kho câu hỏi',
    icon: Database,
    exact: false,
  },
  {
    href: '/teacher/classes',
    label: 'Lớp học',
    icon: Users,
    exact: false,
  },
] as const;

interface TeacherNavProps {
  variant: 'desktop' | 'mobile';
}

export function TeacherNav({ variant }: TeacherNavProps) {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  if (variant === 'mobile') {
    return (
      <nav
        aria-label="Điều hướng Giảng viên"
        className="flex gap-1.5 overflow-x-auto border-t border-white/20 bg-[#0369A1] px-3 py-2"
      >
        {TEACHER_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-[10px] px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-white text-[#0284C7] shadow-2xs'
                  : 'text-white/95 hover:bg-white/15 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Menu chính Giảng viên" className="flex-1 space-y-1.5 px-3 py-4">
      {TEACHER_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              active
                ? 'bg-white text-[#0284C7] shadow-2xs'
                : 'text-white/95 hover:bg-white/15 hover:text-white'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active ? 'text-[#0284C7]' : 'text-[#BAE6FD]'
              }`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
