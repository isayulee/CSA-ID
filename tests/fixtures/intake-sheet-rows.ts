import type { Hour } from "@/lib/advising-slots";

// Twenty rows from the CSA intake Sheet, November 2026, as the CSA team shared them for #177. Only the
// answers the parsers read are kept, word for word; names, emails, Student Numbers, topics and the Peer
// Adviser column are left out, and each Timestamp is cut to the minute.

/** A Course list holding the codes these rows name, without section numbers. */
export const sheetCourseCodes = new Set([
  "CE132P", "CE135", "CH173P", "CM011", "CPE111", "MATH165", "MATH166", "MATH170", "MATH176", "MATH177", "PHY104",
]);

type Weekday = 1 | 2 | 3 | 4 | 5 | 6;

export type SheetRow = {
  timestamp: string;
  course: string;
  availableDays: string;
  availableTimes: string;
  scheduledDate: string;
  remarks: string;
  /** How a person reads the row. Weekly slots are every listed weekday at every listed hour. */
  reads: {
    courseCode: string | null;
    times: { weekdays: Weekday[]; hours: Hour[] } | "times unclear";
    status: "pending" | "done" | "rescheduled" | "no_peer_adviser_available";
    scheduledOn: string | null;
  };
};

export const sheetRows: SheetRow[] = [
  {
    timestamp: "2026-11-05T11:26:00+08:00",
    course: "MATH 165, CMO11",
    availableDays: "Monday, Tuesday, Wednesday, Thursday, Friday",
    availableTimes: "9:00 am to 1:00 pm",
    scheduledDate: "10-Nov-2026",
    remarks: "Done",
    reads: { courseCode: "MATH165", times: { weekdays: [1, 2, 3, 4, 5], hours: [9, 10, 11, 12] }, status: "done", scheduledOn: "2026-11-10" },
  },
  {
    timestamp: "2026-11-05T11:59:00+08:00",
    course: "Chemical Engineering Calculations 2/CH173P",
    availableDays: "Tuesday, Friday",
    availableTimes: "9:00 AM - 3:00 PM",
    scheduledDate: "Nov. 6, 2026\n11:00 AM onwards",
    remarks: "Done",
    reads: { courseCode: "CH173P", times: { weekdays: [2, 5], hours: [9, 10, 11, 12, 13, 14] }, status: "done", scheduledOn: "2026-11-06" },
  },
  {
    timestamp: "2026-11-07T17:38:00+08:00",
    course: "Calculus 1/MATH176",
    availableDays: "Wednesday, Friday",
    availableTimes: "1:00pm to 5:00pm",
    scheduledDate: "11-Nov-2026 1:00-5:00",
    remarks: "Done",
    reads: { courseCode: "MATH176", times: { weekdays: [3, 5], hours: [13, 14, 15, 16] }, status: "done", scheduledOn: "2026-11-11" },
  },
  {
    timestamp: "2026-11-08T13:12:00+08:00",
    // No code: a Peer Adviser picks the Course.
    course: "Calc 1",
    availableDays: "Monday",
    availableTimes: "10am to 3 pm",
    scheduledDate: "11-Nov-2026 1:00-5:00",
    remarks: "Done",
    reads: { courseCode: null, times: { weekdays: [1], hours: [10, 11, 12, 13, 14] }, status: "done", scheduledOn: "2026-11-11" },
  },
  {
    timestamp: "2026-11-08T22:18:00+08:00",
    course: "Calculus2/Math177",
    availableDays: "Wednesday, Thursday, Friday",
    availableTimes: "10am-2pm",
    scheduledDate: "19-Nov-26 10:00-12:00",
    remarks: "Rescheduled",
    reads: { courseCode: "MATH177", times: { weekdays: [3, 4, 5], hours: [10, 11, 12, 13] }, status: "rescheduled", scheduledOn: "2026-11-19" },
  },
  {
    timestamp: "2026-11-08T22:22:00+08:00",
    course: "PHYSICS FOR ENGINEERS 1/PHY104",
    availableDays: "Wednesday, Thursday, Friday",
    availableTimes: "10am to 2pm",
    scheduledDate: "19-Nov-26 12:00-14:00",
    remarks: "Rescheduled",
    reads: { courseCode: "PHY104", times: { weekdays: [3, 4, 5], hours: [10, 11, 12, 13] }, status: "rescheduled", scheduledOn: "2026-11-19" },
  },
  {
    timestamp: "2026-11-09T09:27:00+08:00",
    course: "Calculus 1 ",
    availableDays: "Wednesday",
    availableTimes: "1:00pm to 4:30pm",
    // The year is a typo for 26: the form came in on 9 November 2026.
    scheduledDate: "12-Nov-27",
    remarks: "Done",
    reads: { courseCode: null, times: { weekdays: [3], hours: [13, 14, 15, 16] }, status: "done", scheduledOn: "2026-11-12" },
  },
  {
    timestamp: "2026-11-09T18:53:00+08:00",
    course: "MATH170",
    availableDays: "Monday, Wednesday",
    availableTimes: "10:30am - 12:00nn",
    scheduledDate: "",
    remarks: "",
    reads: { courseCode: "MATH170", times: { weekdays: [1, 3], hours: [10, 11] }, status: "pending", scheduledOn: null },
  },
  {
    timestamp: "2026-11-09T23:05:00+08:00",
    course: "Calculus 1/MATH176",
    availableDays: "Thursday",
    availableTimes: "10:30 AM to 1:30 PM",
    scheduledDate: "12-Nov-26 10:30 - 1:30",
    remarks: "Done",
    reads: { courseCode: "MATH176", times: { weekdays: [4], hours: [10, 11, 12, 13] }, status: "done", scheduledOn: "2026-11-12" },
  },
  {
    timestamp: "2026-11-10T01:59:00+08:00",
    course: "Discrete Mathematics/CPE111-4",
    availableDays: "Thursday",
    availableTimes: "3:00pm to 4:00pm",
    scheduledDate: "",
    remarks: "Pending",
    reads: { courseCode: "CPE111", times: { weekdays: [4], hours: [15] }, status: "pending", scheduledOn: null },
  },
  {
    timestamp: "2026-11-10T13:53:00+08:00",
    course: "MATH170",
    availableDays: "Monday, Tuesday, Wednesday, Thursday",
    availableTimes: "Will vary",
    scheduledDate: "",
    remarks: "Done",
    reads: { courseCode: "MATH170", times: "times unclear", status: "done", scheduledOn: null },
  },
  {
    timestamp: "2026-11-10T14:01:00+08:00",
    course: "CM011",
    availableDays: "Tuesday, Wednesday, Thursday",
    availableTimes: "(11:00am to 3:00pm)",
    scheduledDate: "22-Nov-26 | 3:00 - 5:00pm",
    remarks: "Done",
    reads: { courseCode: "CM011", times: { weekdays: [2, 3, 4], hours: [11, 12, 13, 14] }, status: "done", scheduledOn: "2026-11-22" },
  },
  {
    timestamp: "2026-11-10T14:30:00+08:00",
    course: "CE135-06",
    availableDays: "Wednesday",
    // Left for a Peer Adviser, like "anytime" in the parser's own tests.
    availableTimes: "at any time",
    scheduledDate: "",
    remarks: "Pending",
    reads: { courseCode: "CE135", times: "times unclear", status: "pending", scheduledOn: null },
  },
  {
    timestamp: "2026-11-10T14:33:00+08:00",
    course: "CE135-06",
    availableDays: "Wednesday",
    availableTimes: "at any time",
    scheduledDate: "",
    remarks: "Pending",
    reads: { courseCode: "CE135", times: "times unclear", status: "pending", scheduledOn: null },
  },
  {
    timestamp: "2026-11-10T16:15:00+08:00",
    course: "CPE111-4",
    availableDays: "Thursday",
    availableTimes: "3-4pm",
    scheduledDate: "",
    remarks: "Pending",
    reads: { courseCode: "CPE111", times: { weekdays: [4], hours: [15] }, status: "pending", scheduledOn: null },
  },
  {
    timestamp: "2026-11-10T17:16:00+08:00",
    // CHEM011 is not a code on the list, so a Peer Adviser picks the Course.
    course: "Chem 011",
    availableDays: "Wednesday",
    availableTimes: "1-2pm",
    scheduledDate: "13-Nov-2026 \n1:00 to 2:00 PM",
    remarks: "Done",
    reads: { courseCode: null, times: { weekdays: [3], hours: [13] }, status: "done", scheduledOn: "2026-11-13" },
  },
  {
    timestamp: "2026-11-10T18:58:00+08:00",
    course: "Structural Theory 2/CE132P-5 ",
    availableDays: "Wednesday, Thursday",
    // Different hours per day; weekly slots repeat one set of hours, so a Peer Adviser reads it.
    availableTimes: "Wed - 1:30pm to 5:00pm, Thurs - 10:30am to 1:30pm",
    scheduledDate: "",
    remarks: "No Peer Adviser Available",
    reads: { courseCode: "CE132P", times: "times unclear", status: "no_peer_adviser_available", scheduledOn: null },
  },
  {
    timestamp: "2026-11-12T18:58:00+08:00",
    course: "MATH166/Math170",
    availableDays: "Monday, Wednesday",
    availableTimes: "2-4pm",
    scheduledDate: "17-Nov-2026 | 2 - 4pm",
    remarks: "Done",
    reads: { courseCode: "MATH166", times: { weekdays: [1, 3], hours: [14, 15] }, status: "done", scheduledOn: "2026-11-17" },
  },
  {
    timestamp: "2026-11-13T07:44:00+08:00",
    course: "General Chemistry for Engineers/CM011",
    availableDays: "Tuesday, Wednesday, Thursday",
    availableTimes: "08:00am to 1:30pm",
    scheduledDate: "18-Nov-2026",
    remarks: "Done",
    reads: { courseCode: "CM011", times: { weekdays: [2, 3, 4], hours: [8, 9, 10, 11, 12, 13] }, status: "done", scheduledOn: "2026-11-18" },
  },
  {
    timestamp: "2026-11-13T10:20:00+08:00",
    course: "Calculus 1/Math176",
    availableDays: "Friday",
    availableTimes: "1:00pm to 4:00pm",
    scheduledDate: "20-Nov-26 | 1-3PM",
    remarks: "Rescheduled",
    reads: { courseCode: "MATH176", times: { weekdays: [5], hours: [13, 14, 15] }, status: "rescheduled", scheduledOn: "2026-11-20" },
  },
];
