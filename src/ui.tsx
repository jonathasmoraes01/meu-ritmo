import type { ReactNode } from 'react';

export function Panel({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{title && <h2>{title}</h2>}{children}</section>;
}
export function PageTitle({ title, description, subtitle, action, children }: { title: ReactNode; description?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return <header className="page-title"><div><h1>{title}</h1>{(description || subtitle) && <p>{description || subtitle}</p>}</div>{action ?? children}</header>;
}
