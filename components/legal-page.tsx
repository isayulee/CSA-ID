import Link from "next/link";
import type { LegalDocument } from "@/lib/legal";

export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <main className="legalPage" id="main">
      <Link className="textLink" href="/">Back to home</Link>
      <article>
        <h1>{document.title}</h1>
        <p className="legalMeta">Version {document.version} · Effective {document.effectiveDate}</p>
        {document.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.items && <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
          </section>
        ))}
      </article>
    </main>
  );
}
