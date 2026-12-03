import { describe, expect, it } from "vitest";
import { parseScheduledDate, statusFromRemarks } from "@/lib/advising-request-intake";
import { parseAvailableTimes, parseCourseCode } from "@/lib/advising-request-parsing";
import { sheetCourseCodes, sheetRows } from "./fixtures/intake-sheet-rows";

describe("the intake parsers on real Sheet rows", () => {
  it.each(sheetRows.map((row, index) => [index + 1, row] as const))("read fixture row %i as a person does", (_, row) => {
    const submittedAt = new Date(row.timestamp);
    const { times } = row.reads;

    expect({
      courseCode: parseCourseCode(row.course, sheetCourseCodes),
      times: parseAvailableTimes({ dayText: row.availableDays, timeText: row.availableTimes, submittedAt }),
      status: statusFromRemarks(row.remarks),
      scheduledOn: parseScheduledDate(row.scheduledDate, submittedAt),
    }).toEqual({
      ...row.reads,
      times:
        times === "times unclear"
          ? { slots: [], timesUnclear: true }
          : { slots: times.weekdays.flatMap((weekday) => times.hours.map((hour) => ({ weekday, onDate: "", hour }))), timesUnclear: false },
    });
  });
});
