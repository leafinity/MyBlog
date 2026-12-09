type PageHeaderVariant = 'primary' | 'sub' | 'section';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  variant?: PageHeaderVariant;
  className?: string;
}

const variantStyles: Record<
  PageHeaderVariant,
  { heading: string; bar: string; rowMargin: string; showDivider: boolean }
> = {
  primary: {
    heading: 'text-3xl md:text-4xl font-extrabold text-gray-900 tracking-tight leading-tight',
    bar: 'w-12 h-1 bg-brand-pink-main rounded-full mt-4',
    rowMargin: '',
    showDivider: false,
  },
  sub: {
    heading: 'text-2xl md:text-3xl font-bold text-gray-900 tracking-tight leading-tight',
    bar: 'w-8 h-1 bg-brand-pink-main rounded-full shrink-0',
    rowMargin: 'mt-3.5',
    showDivider: true,
  },
  section: {
    heading: 'text-xl md:text-2xl font-bold text-gray-900 tracking-tight leading-tight',
    bar: 'w-6 h-1 bg-brand-pink-main rounded-full shrink-0',
    rowMargin: 'mt-3',
    showDivider: true,
  },
};

export default function PageHeader({
  title,
  subtitle,
  eyebrow,
  variant = 'primary',
  className = 'mb-10',
}: PageHeaderProps) {
  const styles = variantStyles[variant];
  const Wrapper = variant === 'section' ? 'div' : 'header';
  const Heading = variant === 'section' ? 'h2' : 'h1';

  return (
    <Wrapper className={className}>
      {eyebrow && (
        <p className="text-xs font-semibold tracking-widest text-brand-pink-main mb-2">
          {eyebrow}
        </p>
      )}
      <Heading className={styles.heading}>{title}</Heading>
      {styles.showDivider ? (
        <div className={`flex items-center gap-3 ${styles.rowMargin}`}>
          <div className={styles.bar} />
          <div className="flex-grow border-t border-gray-200" />
        </div>
      ) : (
        <div className={styles.bar} />
      )}
      {subtitle && (
        <p className="mt-4 text-sm md:text-base text-gray-500 max-w-2xl leading-relaxed">
          {subtitle}
        </p>
      )}
    </Wrapper>
  );
}
