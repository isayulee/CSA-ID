import { Suspense } from "react";
import { LandingHome } from "@/components/landing-home";
import { LandingMotionPrototype } from "@/components/landing-motion-prototype";

export default function Home() {
  if (process.env.NODE_ENV === "development") {
    return (
      <Suspense fallback={<LandingHome />}>
        <LandingMotionPrototype />
      </Suspense>
    );
  }

  return <LandingHome />;
}
