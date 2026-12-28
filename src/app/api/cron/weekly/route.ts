import { NextResponse, type NextRequest } from "next/server";
import { getStore } from "@/lib/store";
import { apiError } from "@/lib/api-log";
import { weeklyReport } from "@/lib/insights";
import {
  checkUserCompetitors,
  checkUserLinkHealth,
  clerkUserEmail,
  sendReportEmail,
  sendWebhook,
} from "@/lib/monitor";

/**
 * Scheduled sweep (29 Dec 2026): health checks + competitor
 * snapshots + weekly reports for every account. Protected by
 * CRON_SECRET (Bearer). Without that env var the endpoint refuses —
 * it never runs open. Point any scheduler at it (Cloudflare Cron
 * Trigger via a scheduled worker, Vercel Cron, cron-job.org):
 *   POST /api/cron/weekly   Authorization: Bearer $CRON_SECRET
 * Email goes out only when Resend is configured; webhook only when
 * the user saved one. The response reports exactly what happened.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured." },
      { status: 503 }
    );
  }
  const header = request.headers.get("authorization") ?? "";
  if (header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const store = getStore();
    const userIds = await store.listAllUserIds();
    const summary = {
      users: userIds.length,
      healthChecked: 0,
      downAlertsSent: 0,
      competitorsChecked: 0,
      reportsWebhook: 0,
      reportsEmail: 0,
      reportsEmailNotConfigured: 0,
    };
    for (const userId of userIds) {
      const settings = await store.getUserSettings(userId);
      const probes = await checkUserLinkHealth(store, userId).catch(() => []);
      summary.healthChecked += probes.length;
      const newlyDown = probes.filter(
        (p) => p.status === "down" && p.previousStatus !== "down"
      );
      if (newlyDown.length > 0 && settings.alertWebhookUrl) {
        const sent = await sendWebhook(settings.alertWebhookUrl, {
          type: "link_down",
          codes: newlyDown.map((p) => p.code),
          at: new Date().toISOString(),
        });
        if (sent) summary.downAlertsSent += 1;
      }
      summary.competitorsChecked += await checkUserCompetitors(
        store,
        userId
      ).catch(() => 0);

      if (settings.weeklyReport) {
        const [links, signups, activations] = await Promise.all([
          store.listLinks(userId),
          store.listSignups(userId, { limit: 1000, offset: 0 }),
          store.listActivations(userId),
        ]);
        const report = weeklyReport(links, signups, activations);
        if (settings.alertWebhookUrl) {
          const sent = await sendWebhook(settings.alertWebhookUrl, {
            type: "weekly_report",
            markdown: report.markdown,
            signups: report.signups,
            unknownShare: report.unknownShare,
          });
          if (sent) summary.reportsWebhook += 1;
        }
        const email = await clerkUserEmail(userId);
        const emailResult = await sendReportEmail(email ?? "", report.markdown);
        if (emailResult === "sent") summary.reportsEmail += 1;
        if (emailResult === "not_configured") {
          summary.reportsEmailNotConfigured += 1;
        }
      }
    }
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return apiError("POST /api/cron/weekly", err, "Cron sweep failed.");
  }
}
