"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import DashboardShell from "./DashboardShell";

/**
 * Legal pages inside the app shell, for signed-in visitors: the
 * sidebar stays in place and the content animates in with the same
 * framer-motion entrance the other dashboard pages use, so navigating
 * from the sidebar is a transition instead of a full layout swap.
 * Signed-out visitors never see this — their pages keep the public
 * minimal layout.
 */
export default function DashboardLegalPage({
  active,
  children,
}: {
  active:
    | "privacy"
    | "terms"
    | "refund"
    | "payment-terms"
    | "subscription-policy"
    | "taxes"
    | "chargebacks";
  children: ReactNode;
}) {
  return (
    <DashboardShell active={active}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </DashboardShell>
  );
}
