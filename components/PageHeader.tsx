interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  variant?: 'primary' | 'sub';
  className?: string;
}

export default function PageHeader({
  title,
  subtitle,
  eyebrow,
  variant = 'primary',
  className = 'mb-10',
}: PageHeaderProps) {
  const isSub = variant === 'sub';

  return (
    <header className={className}>
      {eyebrow && (
        <p className="text-xs font-semibold tracking-widest text-brand-pink-main mb-2">
          {eyebrow}
        </p>
      )}
      <h1
        className={
          isSub
            ? 'text-2xl md:text-3xl font-bold text-gray-900 tracking-tight leading-tight'
            : 'text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight leading-tight'
        }
      >
        {title}
      </h1>
      {isSub ? (
        <div className="flex items-center gap-3 mt-3.5">
          <div className="w-8 h-1 bg-brand-pink-main rounded-full shrink-0" />
          <div className="flex-grow border-t border-gray-200" />
        </div>
      ) : (
        <div className="w-12 h-1 bg-brand-pink-main rounded-full mt-4" />
      )}
      {subtitle && (
        <p className="mt-4 text-sm md:text-base text-gray-500 max-w-2xl leading-relaxed">
          {subtitle}
        </p>
      )}
    </header>
  );
}
