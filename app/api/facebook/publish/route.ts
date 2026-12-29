import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { getFacebookPage, publishToFacebook } from "../../../lib/facebook";
import { uploadImageTemporarily } from "../../../lib/tempImage";

// POST /api/facebook/publish — publish a post to Facebook Page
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

    // Get the user's connected Facebook page
    const page = await getFacebookPage(userId);
    if (!page) {
      return NextResponse.json(
        { error: "No Facebook page connected. Please connect your account from the dashboard." },
        { status: 400 }
      );
    }

    // Upload image to temporary public URL (same as Instagram flow)
    const imageUrl = await uploadImageTemporarily(imageBase64);

    // Build full message with hashtags
    const fullMessage = hashtags
      ? `${caption}\n\n${hashtags}`
      : caption;

    // Publish to Facebook
    const result = await publishToFacebook(
      page.pageAccessToken,
      page.pageId,
      imageUrl,
      fullMessage
    );

    return NextResponse.json({
      success: true,
      postId: result.id,
      message: `Posted to ${page.pageName}`,
    });
  } catch (error: any) {
    console.error("Facebook publish error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to publish to Facebook" },
      { status: 500 }
    );
  }
}
