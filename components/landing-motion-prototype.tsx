"use client";

// Throwaway prototype: compare three animated landing page and geometric motion directions on /.
import { AnimatePresence, useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MapuaSquares } from "@/components/mapua-squares";
import { ProfileCard } from "@/components/profile-card";
import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { SiteHeader } from "@/components/site-header";
import styles from "./landing-motion-prototype.module.css";

const landingVariants = [
  { id: "stage", label: "A · Split Workbench" },
  { id: "tap", label: "B · NFC Tap Stage" },
  { id: "mosaic", label: "C · Architectural Grid" },
] as const;

type LandingVariant = (typeof landingVariants)[number]["id"];

const easeOutExpo = [0.16, 1, 0.3, 1] as const;

const steps = [
  {
    num: "01",
    title: "Sign in with Google",
    body: "Open your Draft Profile. Administrators can sign in the same way to review Abuse Reports.",
    stageTitle: "Google sign-in",
    stageDetail: "One Google account opens your Draft Profile and, once approved, the Peer Adviser Portal.",
  },
  {
    num: "02",
    title: "Add session details",
    body: "Choose your photo, links, background, and evaluation form.",
    stageTitle: "Draft Profile editor",
    stageDetail: "Update your role, accent color, and Social Links in private before anyone sees them.",
  },
  {
    num: "03",
    title: "Publish your Profile",
    body: "Share the permanent URL on your NFC Card. You can publish updates to the same URL.",
    stageTitle: "Published Profile & NFC URL",
    stageDetail: "Advisees tap your NFC Card after tutoring to open your identity and session evaluation.",
  },
] as const;

const accentSwatches = [
  { name: "Mapúa Crimson", color: "#a81520" },
  { name: "Deep Maroon", color: "#681019" },
  { name: "Forest Slate", color: "#1f5b3a" },
] as const;

const railTiles = [
  { shape: "quarter-tl", color: "gold" },
  { shape: "square", color: "cream" },
  { shape: "circle", color: "crimson" },
  { shape: "quarter-br", color: "gold" },
  { shape: "square", color: "crimson" },
  { shape: "circle", color: "cream" },
  { shape: "quarter-tr", color: "gold" },
  { shape: "square", color: "cream" },
] as const;

function useAmbientActive(ref: React.RefObject<HTMLElement | null>) {
  const inView = useInView(ref, { amount: 0.01 });
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return inView && visible && !prefersReducedMotion;
}

function SplitWorkbenchVariant() {
  const [accent, setAccent] = useState<string>(accentSwatches[0].color);

  return (
    <div className={styles.stageWrap}>
      <section className={styles.stageHero}>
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

          <div>
            <div className={styles.stageVisual} aria-hidden="true">
              <div className={styles.stageWedge} />
              <MapuaSquares className={`heroSquares ${styles.stageSquares}`} mode="cascade" />

              <div className={styles.stageEditor}>
                <div className="windowBar">
                  <span /><span /><span />
                  <b>Profile editor</b>
                </div>
                <div className="editorBody">
                  <div className="editorRail"><span className="active" /><span /><span /><span /></div>
                  <div className="editorForm">
                    <p>Draft Profile</p>
                    <label>Name <span>Alex Santos</span></label>
                    <label>Role <span>Peer Adviser</span></label>
                    <label>Profile color <i style={{ backgroundColor: accent }} /></label>
                  </div>
                </div>
              </div>

              <div className={styles.stageCardDock}>
                <ProfileCard compact primary={accent} />
              </div>
            </div>
            <div className={styles.swatchRow} role="group" aria-label="Preview accent color">
              <span>Preview color</span>
              <div className={styles.swatches}>
                {accentSwatches.map((item) => (
                  <button
                    key={item.color}
                    type="button"
                    aria-label={item.name}
                    aria-pressed={accent === item.color}
                    className={styles.swatchButton}
                    style={{ backgroundColor: item.color }}
                    onClick={() => setAccent(item.color)}
                  />
                ))}
              </div>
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
    </div>
  );
}

function NfcTapStageVariant() {
  const [tapped, setTapped] = useState(true);
  const publishedButton = useRef<HTMLButtonElement>(null);
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={styles.tapWrap}>
      <section className={styles.tapHero}>
        <div className="shell">
          <div className={styles.tapIntro}>
            <h1>Find your Peer Adviser after a tutoring session</h1>
            <p className={styles.tapLead}>
              Tap your Peer Adviser’s NFC Card to open their Published Profile, find their Social Links, and complete the session evaluation.
            </p>
            <div className={styles.tapActions}>
              <Link className="button" href="/login">Sign in with Google</Link>
              <Link className="buttonSecondary" href="/id/demo">View a sample Profile</Link>
            </div>
          </div>

          <div className={styles.tapStage}>
            <div className={styles.wingLeft} aria-hidden="true">
              <MapuaSquares mode="drift" />
            </div>

            <div className={styles.tapCenter}>
              <div className={styles.tapToggleBar} role="group" aria-label="NFC tap demonstration">
                <button
                  type="button"
                  aria-pressed={!tapped}
                  onClick={() => setTapped(false)}
                >
                  Physical NFC Card
                </button>
                <button
                  type="button"
                  ref={publishedButton}
                  aria-pressed={tapped}
                  onClick={() => setTapped(true)}
                >
                  Published Profile
                </button>
              </div>

              <div className={styles.tapStageFrame}>
                {!prefersReducedMotion && !tapped && (
                  <m.div
                    className={styles.nfcWave}
                    aria-hidden="true"
                    initial={{ scale: 0.92, opacity: 0.45 }}
                    animate={{ scale: 1.12, opacity: 0 }}
                    transition={{ duration: 0.65, ease: easeOutExpo }}
                  />
                )}
                {!tapped ? (
                  <button
                    type="button"
                    className={styles.nfcPhysicalCard}
                    onClick={() => {
                      setTapped(true);
                      publishedButton.current?.focus({ preventScroll: true });
                    }}
                  >
                    <span className={styles.nfcChip} aria-hidden="true" />
                    <strong>Mapúa CSA · Peer Adviser</strong>
                    <span>/id/demo</span>
                    <em>Activate NFC tap</em>
                  </button>
                ) : (
                  <div className={styles.tapProfileDock}>
                    <ProfileCard compact />
                  </div>
                )}
              </div>
            </div>

            <div className={styles.wingRight} aria-hidden="true">
              <MapuaSquares mode="drift" />
            </div>
          </div>
        </div>
      </section>

      <section className={styles.tapTrackSection}>
        <div className="shell">
          <div className={styles.tapTrackHead}>
            <h2>Prepare for your next session</h2>
            <p>
              The private Portal is in development. It will give approved Peer Advisers a place to find Teaching Kits and coordinate Advising Requests.
            </p>
          </div>
          <ol className={styles.tapTrack}>
            {steps.map((step) => (
              <li key={step.num} className={styles.tapStep}>
                <span className={styles.tapStepNum}>{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}

function ArchitecturalGridVariant() {
  const [activeStep, setActiveStep] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const railActive = useAmbientActive(railRef);
  const prefersReducedMotion = useReducedMotion();
  const current = steps[activeStep];

  return (
    <div className={styles.mosaicWrap}>
      <div className={styles.mosaicShell}>
        <aside ref={railRef} className={styles.mosaicRail} aria-hidden="true">
          <div className={styles.railGrid}>
            {railTiles.map((tile, index) => {
              const isQuarter = tile.shape.startsWith("quarter");
              return (
                <m.span
                  key={index}
                  className={styles.railTile}
                  data-shape={tile.shape}
                  data-color={tile.color}
                  initial={false}
                  animate={
                    railActive
                      ? isQuarter
                        ? { rotate: [0, 90, 90, 0], scale: [1, 0.9, 1] }
                        : {
                            x: [0, index % 2 === 0 ? 4 : -4, 0],
                            y: [0, index % 2 === 0 ? -5 : 5, 0],
                            scale: [1, 0.86, 1],
                          }
                      : { rotate: 0, x: 0, y: 0, scale: 1 }
                  }
                  transition={
                    railActive
                      ? {
                          duration: isQuarter ? 2.8 : 2.4,
                          delay: index * 0.07,
                          ease: easeOutExpo,
                        }
                      : { duration: 0.2 }
                  }
                />
              );
            })}
          </div>
        </aside>

        <div className={styles.mosaicMain}>
          <section className={styles.mosaicTop}>
            <div className={styles.mosaicCopy}>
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
            <div className={styles.mosaicSquares}>
              <MapuaSquares mode="ambient" />
            </div>
          </section>

          <section className={styles.mosaicInteractive} aria-labelledby="mosaic-steps-heading">
            <div className={styles.mosaicSteps}>
              <h2 id="mosaic-steps-heading">Prepare for your next session</h2>
              <p className={styles.mosaicSub}>
                The private Portal is in development. It will give approved Peer Advisers a place to find Teaching Kits and coordinate Advising Requests.
              </p>
              <div className={styles.stepTabs} role="group" aria-label="How CSA Digital Profile works">
                {steps.map((step, index) => {
                  const selected = index === activeStep;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      aria-pressed={selected}
                      className={styles.stepTab}
                      onClick={() => setActiveStep(index)}
                    >
                      <span className={styles.stepTabNum}>{step.num}</span>
                      <span>
                        <strong>{step.title}</strong>
                        <small>{step.body}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={styles.mosaicStage} aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={current.num}
                  className={styles.mosaicPreview}
                  initial={prefersReducedMotion ? false : { opacity: 0.7, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: easeOutExpo }}
                >
                  <div className={styles.mosaicPreviewHead}>
                    <span>{current.num}</span>
                    <h3>{current.stageTitle}</h3>
                  </div>
                  <p>{current.stageDetail}</p>

                  {activeStep === 0 && (
                    <div className={styles.mockSignIn}>
                      <div className={styles.mockGoogle}>
                        <span aria-hidden="true">G</span>
                        <strong>Continue with Google</strong>
                      </div>
                      <p>Sample NFC Card destination <code>/id/demo</code></p>
                    </div>
                  )}

                  {activeStep === 1 && (
                    <div className={styles.mockDraft}>
                      <div><span>Display name</span><strong>Alex Santos</strong></div>
                      <div><span>Role</span><strong>Peer Adviser</strong></div>
                      <div><span>Evaluation URL</span><strong>CSA Session Form</strong></div>
                    </div>
                  )}

                  {activeStep === 2 && (
                    <div className={styles.mockProfileWrap}>
                      <ProfileCard compact />
                    </div>
                  )}
                </m.div>
              </AnimatePresence>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function LandingMotionPrototype() {
  const searchParams = useSearchParams();
  const requested = searchParams.get("variant");
  const variant: LandingVariant = landingVariants.find((item) => item.id === requested)?.id ?? "stage";

  return (
    <>
      <SiteHeader />
      <main id="main" className={styles.prototypeMain}>
        {variant === "stage" && <SplitWorkbenchVariant />}
        {variant === "tap" && <NfcTapStageVariant />}
        {variant === "mosaic" && <ArchitecturalGridVariant />}
      </main>
      <footer className={`homeFooter ${styles.prototypeFooter}`}>
        <div className="shell footerInner">
          <span>Mapúa University · Center for Student Advising</span>
          <div>
            <Link href="/login">Sign in with Google</Link>
            <Link href="/id/demo">View a sample Profile</Link>
          </div>
        </div>
      </footer>
      <PrototypeSwitcher
        variants={landingVariants}
        current={variant}
        ariaLabel="Landing page animation prototype"
      />
    </>
  );
}
