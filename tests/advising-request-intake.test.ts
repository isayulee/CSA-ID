import { describe, expect, it } from "vitest";
import { parseScheduledDate, statusFromRemarks } from "@/lib/advising-request-intake";

// Add anonymized Remarks from the intake Sheet as rows here.
const remarksExamples = [
  { remarks: "", status: "pending" },
  { remarks: "Pending", status: "pending" },
  { remarks: "DONE", status: "done" },
  { remarks: "done - 2 hrs", status: "done" },
  { remarks: "Rescheduled", status: "rescheduled" },
  { remarks: "Rescheduled to Friday, then done", status: "rescheduled" },
  { remarks: "Cancelled", status: "cancelled" },
  { remarks: "canceled by advisee", status: "cancelled" },
  { remarks: "No Peer Adviser available", status: "no_peer_adviser_available" },
  { remarks: "no peer advisor available this week", status: "no_peer_adviser_available" },
  { remarks: "No response from advisee", status: "no_response_from_advisee" },
  { remarks: "no response from the advisee, cancelled", status: "no_response_from_advisee" },
  { remarks: "Abandoned", status: "pending" },
  { remarks: "undone", status: "pending" },
  { remarks: "not done yet", status: "pending" },
] as const;

describe("statusFromRemarks", () => {
  it.each(remarksExamples)("reads $remarks as $status", ({ remarks, status }) => {
    expect(statusFromRemarks(remarks)).toBe(status);
  });
});

// A Thursday morning in Manila.
const SUBMITTED_AT = new Date("2025-08-21T10:00:00+08:00");

const dateExamples = [
  { text: "27-Aug-25", date: "2025-08-27" },
  { text: "3-Sep-2025", date: "2025-09-03" },
  { text: " 03-sep-25 ", date: "2025-09-03" },
  { text: "2025-08-27", date: "2025-08-27" },
  { text: "Sept. 3, 2025", date: "2025-09-03" },
  { text: "August 27 2025", date: "2025-08-27" },
  // A time after the date is ignored.
  { text: "27-Aug-25 1:00-5:00", date: "2025-08-27" },
  { text: "27-Aug-2025 | 1-3PM", date: "2025-08-27" },
  { text: "Aug. 27, 2025\n11:00 AM onwards", date: "2025-08-27" },
  // A year that puts the date more than half a year from the submission is a typo.
  { text: "27-Aug-26", date: "2025-08-27" },
  { text: "2024-08-27", date: "2025-08-27" },
  { text: "5-Jan-25", date: "2026-01-05" },
  { text: "20-Aug-25", date: null },
  { text: "31-Feb-25", date: null },
  { text: "27-Aug-25x", date: null },
  { text: "Aug 27", date: null },
  { text: "TBA", date: null },
  { text: "", date: null },
] as const;

describe("parseScheduledDate", () => {
  it.each(dateExamples)("reads $text as $date", ({ text, date }) => {
    expect(parseScheduledDate(text, SUBMITTED_AT)).toBe(date);
  });
});
