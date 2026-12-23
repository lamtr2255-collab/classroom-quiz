interface ClassroomQuizLogoProps {
  variant?: 'horizontal' | 'compact' | 'stacked';
  theme?: 'light' | 'dark' | 'mono';
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ClassroomQuizLogo({
  variant = 'horizontal',
  theme = 'light',
  subtitle,
  size = 'md',
}: ClassroomQuizLogoProps) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  const titleSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  const shieldFill =
    theme === 'dark' ? '#DAE8E3' : theme === 'mono' ? '#34443B' : '#657166';
  const shieldStroke =
    theme === 'dark' ? '#FFFFFF' : theme === 'mono' ? '#34443B' : '#34443B';
  const starFill =
    theme === 'dark' ? '#34443B' : theme === 'mono' ? '#FFFFFF' : '#FDE8D3';
  const bookFill =
    theme === 'dark' ? '#657166' : theme === 'mono' ? '#FFFFFF' : '#DAE8E3';
  const bookStroke =
    theme === 'dark' ? '#FFFFFF' : theme === 'mono' ? '#FFFFFF' : '#FFFFFF';
  const spineStroke =
    theme === 'dark' ? '#DAE8E3' : theme === 'mono' ? '#34443B' : '#657166';

  /* WCAG 2.1 AA: #FFFFFF on #657166 = 5.11:1 (PASS); #435247 on #FFF = 8.28:1 */
  const textColor =
    theme === 'dark' ? 'text-white' : 'text-[var(--ink-primary)]';
  const subColor =
    theme === 'dark' ? 'text-white' : 'text-[var(--ink-secondary)]';

  const mark = (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${iconSize} shrink-0`}
      aria-hidden="true"
    >
      <path
        d="M32 5L54 13.5V31.5C54 45.2 44.3 55.4 32 59.5C19.7 55.4 10 45.2 10 31.5V13.5L32 5Z"
        fill={shieldFill}
        stroke={shieldStroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M32 13L33.7 17.3L38 19L33.7 20.7L32 25L30.3 20.7L26 19L30.3 17.3L32 13Z"
        fill={starFill}
      />
      <path
        d="M19 31.5C23.5 30.2 28.2 31.2 32 34C35.8 31.2 40.5 30.2 45 31.5V44.5C40.5 43.2 35.8 44.2 32 47C28.2 44.2 23.5 43.2 19 44.5V31.5Z"
        fill={bookFill}
        stroke={bookStroke}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M32 34V47"
        stroke={spineStroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );

  if (variant === 'compact') {
    return mark;
  }

  if (variant === 'stacked') {
    return (
      <div className="flex flex-col items-center text-center">
        {mark}
        <span className={`mt-2 font-bold tracking-tight ${titleSize} ${textColor}`}>
          Classroom Quiz
        </span>
        {subtitle && (
          <span className={`mt-0.5 text-xs font-medium ${subColor}`}>
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {mark}
      <div className="min-w-0">
        <span
          className={`block truncate font-bold tracking-tight leading-tight ${titleSize} ${textColor}`}
        >
          Classroom Quiz
        </span>
        {subtitle && (
          <span className={`block truncate text-[11px] font-medium ${subColor}`}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
