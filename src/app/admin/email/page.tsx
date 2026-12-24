import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { BroadcastForm, DirectEmailForm } from "@/components/admin/committee-forms";
import { ReminderForm } from "@/components/admin/reminder-form";
import { CertificateEmailForm } from "@/components/admin/certificate-email-form";
import { Notice } from "@/components/ui/notice";
import { ACCOUNT_TYPE_LABEL } from "@/lib/accounts";
import { emailConfigured } from "@/lib/email/resend";
import { loadEmailTemplates } from "@/lib/email/saved-templates";
import type { NotAcceptedGroup } from "@/lib/email/presets";
import type { AccountType } from "@/lib/types";
import { ScheduledEmails, type ScheduledItem } from "@/components/admin/scheduled-emails";
import type { ScheduledRow } from "@/lib/email/scheduled-run";

export const metadata: Metadata = { title: "Group email" };
export const dynamic = "force-dynamic";
// Sending with login details sets up accounts one by one, so allow time for a large group.
export const maxDuration = 300;

const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" });

export default async function EmailPage() {
  const { db, profile, user } = await requireAccess("send_email", "/admin/email");
  const certificates = profile.access.owner || profile.access.can.manage_certificates;
  const [{ data: people }, { data: sent }, { data: directory }, notAccepted, templates, upcoming, finished, heartbeat] = await Promise.all([
    db.rpc("audience_counts"),
    db.from("email_broadcasts").select("*").order("created_at", { ascending: false }).limit(20),
    db.rpc("email_directory"),
    db.rpc("not_accepted_recipients"),
    loadEmailTemplates(db),
    db.from("scheduled_emails").select("*").in("status", ["scheduled", "sending"]).order("send_at").limit(100),
    db.from("scheduled_emails").select("*").in("status", ["sent", "failed", "cancelled"]).order("updated_at", { ascending: false }).limit(15),
    db.from("scheduled_email_heartbeat").select("checked_at").maybeSingle(),
  ]);
  const toItem = (r: ScheduledRow): ScheduledItem => {
    const f = (k: string) => r.fields.find(([n]) => n === k)?.[1];
    const text: ScheduledItem["text"] =
      r.kind === "group" || r.kind === "direct" ? { subject: f("subject") ?? "", body: f("body") ?? "" } : r.kind === "reminder" ? { note: f("note") ?? "", date: f("date") ?? "", time: f("time") ?? "" } : { note: f("note") ?? "" };
    return {
      id: r.id, kind: r.kind, sendAt: r.send_at, status: r.status, subject: r.subject, audience: r.audience, recipientCount: r.recipient_count,
      sendAsName: r.send_as_name, mine: r.send_as === user.id, text, startedAt: r.started_at, finishedAt: r.finished_at, cancelledAt: r.cancelled_at, result: r.result,
    };
  };
  const scheduledReady = !upcoming.error;
  const scheduleProblem = !scheduledReady
    ? "Scheduling isn't set up yet. Run supabase/migrations/20270103000000_scheduled_emails.sql in Supabase, then you can schedule emails."
    : !process.env.SUPABASE_SERVICE_ROLE_KEY
      ? "Scheduled emails can't go until SUPABASE_SERVICE_ROLE_KEY is added in Vercel. Add it and redeploy."
      : !process.env.CRON_SECRET
        ? "Scheduled emails can't go until CRON_SECRET is set, in Vercel and as a GitHub repository secret (the same random value in both). Add it and redeploy."
        : !emailConfigured()
          ? "Scheduled emails will wait until email is set up (see above)."
          : null;
  const waiting = ((upcoming.data ?? []) as ScheduledRow[]).map(toItem);
  // Null until setup file 48 is run, so the form can say so.
  const notAcceptedCounts: Record<NotAcceptedGroup, number> | null = notAccepted.error
    ? null
    : {
        attending: ((notAccepted.data ?? []) as { attending: boolean }[]).filter((r) => r.attending).length,
        not_attending: ((notAccepted.data ?? []) as { attending: boolean }[]).filter((r) => !r.attending).length,
      };
  const everyone = (directory ?? []) as { email: string; full_name: string | null; detail: string; joined: boolean }[];
  const selected = everyone.filter((p) => !p.joined).length;
  const counts: Partial<Record<AccountType, number>> = {};
  for (const p of (people ?? []) as { account_type: AccountType; account_status: string; total: number }[])
    if (p.account_status === "approved") counts[p.account_type] = (counts[p.account_type] ?? 0) + Number(p.total);

  return (
    <div className="space-y-6">
      <AdminHeader
        title="Group email"
        description="Email a whole group or one person. Each person gets their own copy with their first name, so nobody sees anyone else's address. Numbers show approved accounts in each group."
      />
      {!emailConfigured() && (
        <Notice tone="warning" title="Email isn't set up yet">
          Add RESEND_API_KEY and EMAIL_FROM in Vercel, then redeploy. Until then you can draft and count recipients, but nothing is sent.
        </Notice>
      )}
      {waiting.length > 0 && (
        <p className="text-sm text-slate-700">
          <a href="#scheduled" className="font-semibold text-electric-600 underline underline-offset-4">{waiting.length} {waiting.length === 1 ? "email is" : "emails are"} scheduled</a>
          {" "}· next {waiting[0].status === "sending" ? "sending now" : `on ${when(waiting[0].sendAt)}`}
        </p>
      )}
      {certificates && (
        <div id="certificates" className="scroll-mt-24">
          <Panel title="Certificates are ready">
            <p className="-mt-2 mb-5 text-sm text-slate-700">
              Tell everyone with a certificate that it&apos;s ready to download. Each email thanks the person for what they did on the day: prize winners are congratulated, presenters thanked for their talk or poster by title, speakers, workshop leads, judges and the committee for their part, and delegates for coming. It lists all their certificates, links to My Hub, and explains how to add them to LinkedIn and how anyone can check them.
            </p>
            <CertificateEmailForm />
          </Panel>
        </div>
      )}
      <Panel title="Deadline reminders">
        <p className="-mt-2 mb-5 text-sm text-slate-700">
          Remind people what they still need to do, by when, and that their place may be given to someone else. Each person gets their own checklist, worked out from their account, so nobody is asked for something they&apos;ve already done.
        </p>
        <ReminderForm />
      </Panel>
      <Panel title="Email a group">
        <BroadcastForm counts={counts} selected={selected} templates={templates} notAcceptedCounts={notAcceptedCounts} />
      </Panel>
      <Panel title="Email one person">
        <DirectEmailForm people={everyone} templates={templates} />
      </Panel>
      <div id="scheduled" className="scroll-mt-24">
        <Panel title="Scheduled emails">
          <ScheduledEmails
            upcoming={waiting}
            finished={((finished.data ?? []) as ScheduledRow[]).map(toItem)}
            health={{ problem: scheduleProblem, checkedAt: (heartbeat.data?.checked_at as string | undefined) ?? null }}
          />
        </Panel>
      </div>
      <Panel title="Sent">
        {sent?.length ? (
          <ul className="divide-y divide-navy/10 text-sm">
            {sent.map((b) => (
              <li key={b.id} className="py-3">
                <p className="font-medium text-ink">{b.subject}</p>
                <p className="text-slate-700">
                  {when(b.created_at)} · {b.sender_name || "Committee"} ·{" "}
                  {b.recipient_email
                    ? <>To {b.recipient_email} · {b.delivered_count ? "Sent" : "Not sent"}</>
                    : <>{b.purpose === "marketing" ? "News" : "Conference update"} · {[...(b.audience_types as AccountType[]).map((t) => ACCOUNT_TYPE_LABEL[t]), ...(b.audience_note ? [b.audience_note as string] : [])].join(", ")}{b.include_selected ? " and people not yet signed up" : ""} · {b.delivered_count} of {b.recipient_count} sent</>}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-700">Nothing sent yet.</p>
        )}
      </Panel>
    </div>
  );
}
