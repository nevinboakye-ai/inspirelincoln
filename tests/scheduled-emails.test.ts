import { describe, expect, it } from "vitest";
import { deliveredFrom, formFrom, keptFields, readSendAt } from "@/lib/email/scheduled";
import { addDays, relativeTo, scheduledWhen, ukNowParts } from "@/lib/email/scheduled-shared";

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
};

describe("keeping the form for later", () => {
  it("keeps every field, repeated ones too, but not the buttons or schedule", () => {
    const fd = form([["subject", "Hi"], ["types", "delegate"], ["types", "speaker"], ["exclude", "a@x.test"], ["intent", "schedule"], ["sendAt", "2027-01-05T09:00"], ["scheduleId", "x"], ["$ACTION_ID_abc", ""]]);
    expect(keptFields(fd)).toEqual([["subject", "Hi"], ["types", "delegate"], ["types", "speaker"], ["exclude", "a@x.test"]]);
  });
  it("rebuilds the form with the button pressed", () => {
    const fd = formFrom([["types", "delegate"], ["types", "speaker"], ["intent", "test"]], "send", { scheduleId: "s1" });
    expect(fd.getAll("types")).toEqual(["delegate", "speaker"]);
    expect(fd.get("intent")).toBe("send");
    expect(fd.get("scheduleId")).toBe("s1");
  });
});

describe("when to send", () => {
  const now = new Date("2027-01-04T12:00:00Z");
  it("reads UK winter time", () => {
    const r = readSendAt(form([["sendAt", "2027-01-05T09:00"]]), now);
    expect(r.ok && r.at.toISOString()).toBe("2027-01-05T09:00:00.000Z");
  });
  it("reads UK summer time", () => {
    const r = readSendAt(form([["sendAt", "2027-06-01T09:00"]]), now);
    expect(r.ok && r.at.toISOString()).toBe("2027-06-01T08:00:00.000Z");
  });
  it("refuses the past, too soon, too far ahead or nothing", () => {
    expect(readSendAt(form([["sendAt", "2027-01-04T11:00"]]), now).ok).toBe(false);
    expect(readSendAt(form([["sendAt", "2027-01-04T12:02"]]), now).ok).toBe(false);
    expect(readSendAt(form([["sendAt", "2027-01-04T12:05"]]), now).ok).toBe(true);
    expect(readSendAt(form([["sendAt", "2028-03-01T09:00"]]), now).ok).toBe(false);
    expect(readSendAt(form([]), now).ok).toBe(false);
    expect(readSendAt(form([["sendAt", "tomorrow"]]), now).ok).toBe(false);
  });
});

describe("words", () => {
  it("spells out the day in UK time", () => {
    expect(scheduledWhen("2027-06-01T08:00:00Z")).toBe("Tuesday, 1 June 2027 at 09:00");
    expect(scheduledWhen("2026-12-24T23:30:00Z")).toBe("Thursday, 24 December 2026 at 23:30");
  });
  it("says how long until it goes", () => {
    const now = new Date("2027-01-04T12:00:00Z");
    expect(relativeTo("2027-01-04T12:00:20Z", now)).toBe("in under a minute");
    expect(relativeTo("2027-01-04T12:45:00Z", now)).toBe("in 45 minutes");
    expect(relativeTo("2027-01-04T15:20:00Z", now)).toBe("in 3 hours 20 minutes");
    expect(relativeTo("2027-01-05T14:00:00Z", now)).toBe("in 1 day 2 hours");
    expect(relativeTo("2027-01-09T12:00:00Z", now)).toBe("in 5 days");
    expect(relativeTo("2027-01-04T11:55:00Z", now)).toBe("5 minutes ago");
  });
  it("knows the UK date around midnight and adds days across months", () => {
    expect(ukNowParts(new Date("2027-06-30T23:30:00Z")).date).toBe("2027-07-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("reads how many went from the Send button's message", () => {
    expect(deliveredFrom({ ok: true, message: "Sent to 12 of 14 people." })).toBe(12);
    expect(deliveredFrom({ ok: true, message: "Reminder sent to 3 of 3 people." })).toBe(3);
    expect(deliveredFrom({ ok: true, message: "Sent to Sam Smith." })).toBe(1);
    expect(deliveredFrom({ ok: false })).toBe(0);
  });
});
