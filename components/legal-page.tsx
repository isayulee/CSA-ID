import Link from "next/link";
import styles from "@/components/desk-page.module.css";
import { hasOwnerPlaceholders, type LegalDocument } from "@/lib/legal";

export function LegalPage({ document }: { document: LegalDocument }) {
  return (
    <main className={styles.page} id="main">
      <article className={`${styles.panel} ${styles.document}`}>
        <Link className="textLink" href="/">Back to home</Link>
        <header>
          <h1>{document.title}</h1>
          <p className={styles.meta}>Version {document.version} · Effective {document.effectiveDate}</p>
        </header>
        {hasOwnerPlaceholders(document) && <p className={styles.notice} role="note">Draft for the owner&apos;s review. Bracketed items still need the owner&apos;s facts, and nothing on this page is in force yet.</p>}
        {document.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.items && <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
          </section>
        ))}
      </article>
    </main>
  );
}
