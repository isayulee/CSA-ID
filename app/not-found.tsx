import Link from "next/link";
import styles from "@/components/desk-page.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <section className={styles.panel}>
        <h1>Page not found</h1>
        <p>This page does not exist or has moved.</p>
        <Link className="textLink" href="/">Back to home</Link>
      </section>
    </main>
  );
}
