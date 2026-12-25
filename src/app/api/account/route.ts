import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getStore } from "@/lib/store";
import { apiError } from "@/lib/api-log";

/**
 * DELETE /api/account — wipe the signed-in user's SignupSleuth data:
 * signups and clicks on their link codes, their links, groups, and
 * settings (store.deleteAllUserData). The Clerk account itself is not
 * touched here; deleting that is Clerk's own flow. Unknown-source
 * (NULL-code) signups belong to no account and are left alone.
 *
 * Auth is required and the wipe is scoped to the caller's own user id
 * from the session — there is no body and no user id parameter, so one
 * account can never wipe another. Idempotent: deleting twice succeeds
 * twice. Errors are generic; the real cause is logged server-side.
 */
export async function DELETE() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: "You need to be signed in." },
        { status: 401 }
      );
    }
    const store = getStore();
    await store.deleteAllUserData(userId);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return apiError(
      "DELETE /api/account",
      err,
      "Could not delete your data."
    );
  }
}
