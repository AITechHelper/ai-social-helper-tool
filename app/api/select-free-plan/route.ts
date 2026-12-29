import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getUserEntitlement, upsertUserEntitlement } from "@/app/lib/db";

export async function POST() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Picking "free" doesn't stop a paid subscription, so it would keep billing.
    const current = await getUserEntitlement(userId);
    if (current?.stripeSubscriptionId && current.plan !== "free" && current.subscriptionStatus !== "inactive") {
      return NextResponse.json(
        { error: "You have a paid plan. To switch to free, cancel it under Manage Account, then Manage Billing." },
        { status: 409 }
      );
    }

    await upsertUserEntitlement({
      clerkUserId: userId,
      subscriptionStatus: "active",
      plan: "free",
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error selecting free plan:", error);
    return NextResponse.json(
      { error: "Failed to activate free plan" },
      { status: 500 }
    );
  }
}
