import Link from "next/link";
import styles from "@/components/desk-page.module.css";

export default function ProfileUnavailable() {
  return (
    <main className={styles.page}>
      <section className={styles.panel}>
        <h1>Profile unavailable</h1>
        <p>This profile is not available.</p>
        <Link className="textLink" href="/">Back to home</Link>
      </section>
    </main>
  );
}
