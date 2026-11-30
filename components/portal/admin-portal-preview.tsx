"use client";

import { useSyncExternalStore } from "react";
import { PortalShell } from "./portal-shell";
import { KitReviews } from "./teaching-kits";
import { getPreview, getSeed, subscribe } from "./model";

export function AdminPortalPreview({ area }: { area: "kit-drafts" }) {
  const state = useSyncExternalStore(subscribe, getPreview, getSeed);
  return (
    <PortalShell area={area} preview>
      <KitReviews drafts={state.drafts} approvedKits={state.kits} />
    </PortalShell>
  );
}
