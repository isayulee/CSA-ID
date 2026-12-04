import Link from "next/link";
import { ProfileCard } from "@/components/profile-card";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero" data-enter>
          <div className="shell heroGrid">
            <div className="heroCopy">
              <h1>One desk for your peer advising team</h1>
              <p className="heroLead">Each Peer Adviser gets a Published Profile that opens from their NFC Card, plus a private Portal for Teaching Kits and Advising Requests.</p>
              <div className="buttonRow">
                <Link className="button" href="/login">Sign in with Google</Link>
                <Link className="buttonSecondary" href="/id/demo">View a sample Profile</Link>
              </div>
              <p className="heroFact">Peer Advisers and Administrators use the same Google sign-in.</p>
            </div>
            <div className="heroVisual" aria-hidden="true">
              <div className="editorWindow">
                <div className="windowBar"><span /><span /><span /><b>Profile editor</b></div>
                <div className="editorBody">
                  <div className="editorRail"><span className="active" /><span /><span /><span /></div>
                  <div className="editorForm">
                    <p>Draft Profile</p>
                    <label>Name <span>Alex Santos</span></label>
                    <label>Role <span>Peer Adviser</span></label>
                    <label>Profile color <i /></label>
                  </div>
                </div>
              </div>
              <div className="heroCard"><ProfileCard compact /></div>
            </div>
          </div>
        </section>

        <section className="mechanismSection">
          <div className="shell mechanismGrid">
            <div>
              <h2>What Adviser Desk does</h2>
              <p>Anyone who taps an NFC Card sees the Peer Adviser’s Published Profile. Behind sign-in, the Portal is where Peer Advisers prepare and coordinate.</p>
            </div>
            <ol className="stepList">
              <li><span>01</span><div><h3>Publish your Profile</h3><p>Add your photo, Social Links and evaluation form to a Draft Profile, then publish it to one permanent URL for your NFC Card.</p></div></li>
              <li><span>02</span><div><h3>Prepare in the Portal</h3><p>Find the Teaching Kit for each Course, and see which Peer Advisers Matching suggests for each Advising Request.</p></div></li>
              <li><span>03</span><div><h3>Keep Profiles safe</h3><p>Visitors can file an Abuse Report on a Published Profile. Administrators review each one.</p></div></li>
            </ol>
          </div>
        </section>
      </main>
      <footer className="homeFooter">
        <div className="shell footerInner"><span>Adviser Desk</span><div><Link href="/login">Sign in with Google</Link><Link href="/id/demo">View a sample Profile</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy Policy</Link></div></div>
      </footer>
    </>
  );
}
