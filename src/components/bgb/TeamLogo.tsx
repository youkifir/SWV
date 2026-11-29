// Логотип команды; если его нет — круг с первой буквой названия.
export default function TeamLogo({ name, url, size = 32 }: { name: string; url: string | null; size?: number }) {
  const base = { width: size, height: size, borderRadius: '50%', flexShrink: 0 } as const;
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={{ ...base, objectFit: 'cover', border: '1px solid var(--border)' }} />;
  }
  return (
    <span
      aria-hidden="true"
      style={{
        ...base,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--surface-raised)',
        border: '1px solid var(--border)',
        color: 'var(--accent-strong)',
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        fontSize: Math.round(size * 0.45),
      }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
