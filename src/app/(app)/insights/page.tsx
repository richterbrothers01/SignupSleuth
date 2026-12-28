import { redirect } from "next/navigation";

/** Insights live inside Analytics now (29 Dec 2026, user fix).
 *  Old /insights links land on the one analytics page. */
export default function InsightsPage() {
  redirect("/analytics");
}
