"use client";

import { catchError, type ErrorInfo } from "next/error";

function PortalOverviewError(_props: object, { retry }: ErrorInfo) {
  return <section aria-labelledby="overview-error">
    <h1 id="overview-error">Adviser Desk</h1>
    <p role="alert">The Adviser Desk couldn&apos;t load your requests, Teaching Kits, and Tasks.</p>
    <button className="button" type="button" onClick={() => retry()}>Try again</button>
  </section>;
}

export const PortalOverviewErrorBoundary = catchError(PortalOverviewError);
