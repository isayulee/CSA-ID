import Link from "next/link";
import { MapuaSquares } from "@/components/mapua-squares";
import { ProfileCard } from "@/components/profile-card";
import { SiteHeader } from "@/components/site-header";

const steps = [
  {
    num: "01",
    title: "Sign in with Google",
    body: "Open your Draft Profile. Administrators can sign in the same way to review Abuse Reports.",
  },
  {
    num: "02",
    title: "Add session details",
    body: "Choose your photo, links, background, and evaluation form.",
  },
  {
    num: "03",
    title: "Publish your Profile",
    body: "Share the permanent URL on your NFC Card. You can publish updates to the same URL.",
  },
] as const;

export function LandingHome() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="hero" data-enter>
          <div className="shell heroGrid">
            <div className="heroCopy">
              <h1>Find your Peer Adviser after a tutoring session</h1>
              <p className="heroLead">
                Tap your Peer Adviser’s NFC Card to open their Published Profile, find their Social Links, and complete the session evaluation.
              </p>
              <div className="buttonRow">
                <Link className="button" href="/login">Sign in with Google</Link>
                <Link className="buttonSecondary" href="/id/demo">View a sample Profile</Link>
              </div>
              <p className="heroFact">Peer Advisers and Administrators use the same Google sign-in.</p>
            </div>
            <div className="heroVisual" aria-hidden="true">
              <MapuaSquares className="heroSquares" mode="cascade" />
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
              <div className="heroCard">
                <ProfileCard compact />
              </div>
            </div>
          </div>
        </section>

        <section className="mechanismSection">
          <div className="shell mechanismGrid">
            <div>
              <h2>Prepare for your next session</h2>
              <p>
                The private Portal is in development. It will give approved Peer Advisers a place to find Teaching Kits and coordinate Advising Requests.
              </p>
            </div>
            <ol className="stepList">
              {steps.map((step) => (
                <li key={step.num}>
                  <span>{step.num}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
      <footer className="homeFooter">
        <div className="shell footerInner">
          <span>Mapúa University · Center for Student Advising</span>
          <div>
            <Link href="/login">Sign in with Google</Link>
            <Link href="/id/demo">View a sample Profile</Link>
          </div>
        </div>
      </footer>
    </>
  );
}
