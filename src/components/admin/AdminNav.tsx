'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import ThemeToggle from '@/components/ThemeToggle';

const GROUPS: { title: string | null; links: { href: string; label: string }[] }[] = [
  { title: null, links: [{ href: '/admin', label: 'Дашборд' }] },
  {
    title: 'SWAG Awards',
    links: [
      { href: '/admin/nominations', label: 'Текущий сезон' },
      { href: '/admin/archive', label: 'Прошлые года' },
      { href: '/admin/codes', label: 'Коды голосующих' },
      { href: '/admin/votes', label: 'Кто как голосовал' },
      { href: '/admin/results', label: 'Результаты' },
      { href: '/admin/seasons', label: 'Сезоны' },
    ],
  },
  { title: 'Турниры', links: [{ href: '/admin/bgb', label: 'BGB Cup' }] },
  {
    title: 'Контент',
    links: [
      { href: '/admin/iceberg', label: 'Айсберг' },
      { href: '/admin/dota', label: 'Dota 2' },
    ],
  },
];

export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
  }

  const isActive = (href: string) => (href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav className="admin-nav">
      <div className="row admin-nav-brand" style={{ gap: 8 }}>
        <Image src="/logo.png" alt="" width={22} height={22} />
        <span className="pill accent">SWV Admin</span>
      </div>

      {GROUPS.map((group, gi) => (
        <div key={gi} className="admin-nav-group">
          {group.title && <p className="admin-nav-group-title">{group.title}</p>}
          {group.links.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  textDecoration: 'none',
                  fontSize: 14,
                  color: active ? 'var(--accent-strong)' : 'var(--text-muted)',
                  background: active ? 'var(--surface-raised)' : 'transparent',
                  borderLeft: `2px solid ${active ? 'var(--accent)' : 'transparent'}`,
                  fontWeight: active ? 600 : 400,
                }}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      ))}

      <div className="admin-nav-footer">
        <Link href="/" target="_blank" className="muted" style={{ fontSize: 13, textDecoration: 'underline' }}>Открыть сайт</Link>
        <div className="row" style={{ marginTop: 12 }}>
          <ThemeToggle />
          <button className="secondary" onClick={handleLogout}>Выйти</button>
        </div>
      </div>
    </nav>
  );
}
