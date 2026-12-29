import Link from "next/link";

export type LegalSection = { title: string; body: string[] };

export function LegalPage({ title, intro, sections, otherHref, otherLabel }: {
  title: string; intro: string; sections: LegalSection[]; otherHref: string; otherLabel: string;
}) {
  return (
    <main className="legal-page">
      <div className="legal-inner">
        <Link href="/login" className="legal-back"><span aria-hidden="true">←</span> Back to PRYSM</Link>
        <header className="legal-head">
          <p className="legal-eyebrow">PRYSM · Legal</p>
          <h1 className="legal-title">{title}</h1>
          <p className="legal-intro">{intro}</p>
          <p className="legal-date">Effective 29 December 2026</p>
        </header>
        {sections.map(section => (
          <section key={section.title} className="legal-section">
            <h2>{section.title}</h2>
            {section.body.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          </section>
        ))}
        <footer className="legal-foot">
          <span>© 2026 PRYSM</span>
          <Link href={otherHref}>{otherLabel}</Link>
          <Link href="/login">Return to PRYSM</Link>
        </footer>
      </div>
    </main>
  );
}
