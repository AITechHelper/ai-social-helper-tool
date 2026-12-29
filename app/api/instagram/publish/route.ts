import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { getFreshInstagramAccount, publishToInstagram } from "../../../lib/instagram";
import { uploadImageTemporarily } from "../../../lib/tempImage";

// POST /api/instagram/publish — publish a post to Instagram
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { imageBase64, caption, hashtags } = body;

    if (!imageBase64) {
      return NextResponse.json(
        { error: "Image is required" },
        { status: 400 }
      );
    }

    // Get the user's connected Instagram account
    const account = await getFreshInstagramAccount(userId);
    if (!account) {
      return NextResponse.json(
        { error: "No Instagram account connected. Please connect your account from the dashboard." },
        { status: 400 }
      );
    }

    // Check token expiry
    if (account.tokenExpiresAt && new Date(account.tokenExpiresAt) < new Date()) {
      return NextResponse.json(
        { error: "Instagram token expired. Please reconnect your account from the dashboard." },
        { status: 401 }
      );
    }

    const imageUrl = await uploadImageTemporarily(imageBase64);

    // Build full caption with hashtags
    const fullCaption = hashtags
      ? `${caption}\n\n${hashtags}`
      : caption;

    // Publish to Instagram
    const result = await publishToInstagram(
      account.accessToken,
      account.instagramUserId,
      imageUrl,
      fullCaption
    );

    return NextResponse.json({
      success: true,
      mediaId: result.id,
      message: `Posted to @${account.username}`,
    });
  } catch (error: any) {
    console.error("Instagram publish error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to publish to Instagram" },
      { status: 500 }
    );
  }
}
