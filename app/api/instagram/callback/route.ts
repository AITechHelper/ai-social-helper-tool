import { NextRequest, NextResponse } from "next/server";
import { oauthCookieName, readOAuthState } from "../../../lib/oauthState";
import { confirmConnectPage } from "../../../lib/oauthConfirm";
import {
  upsertInstagramAccount,
  exchangeForLongLivedToken,
} from "../../../lib/instagram";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://aitechhelper-tool.vercel.app";

// GET /api/instagram/callback — handle OAuth callback from Instagram
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      console.error("Instagram OAuth error:", error, searchParams.get("error_description"));
      return NextResponse.redirect(
        new URL("/dashboard?instagram=denied", baseUrl)
      );
    }

    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/dashboard?instagram=error", baseUrl)
      );
    }

    const issued = readOAuthState(state, "instagram");
    if (!issued) {
      return NextResponse.redirect(new URL("/dashboard?instagram=error", baseUrl));
    }

    // Same browser that started the connection: finish. Otherwise ask first.
    if (request.cookies.get(oauthCookieName("instagram"))?.value !== issued.nonce) {
      return await confirmConnectPage("instagram", issued.userId, code, state);
    }

    return await finishConnect(issued.userId, code);
  } catch (error) {
    console.error("Instagram callback error:", error);
    return NextResponse.redirect(new URL("/dashboard?instagram=error", baseUrl));
  }
}

// POST /api/instagram/callback — the "Yes, connect" button on the confirmation page
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const code = String(form.get("code") ?? "");
    const issued = readOAuthState(String(form.get("state") ?? ""), "instagram");
    if (!code || !issued) {
      return NextResponse.redirect(new URL("/dashboard?instagram=error", baseUrl), 303);
    }
    return await finishConnect(issued.userId, code);
  } catch (error) {
    console.error("Instagram callback error:", error);
    return NextResponse.redirect(new URL("/dashboard?instagram=error", baseUrl), 303);
  }
}

// Trade the one-time code for a token and save the connection.
async function finishConnect(userId: string, code: string): Promise<NextResponse> {
  const appId = process.env.INSTAGRAM_APP_ID!;
  const appSecret = process.env.INSTAGRAM_APP_SECRET!;
  const redirectUri = `${baseUrl}/api/instagram/callback`;

  // Exchange code for short-lived token
  const tokenRes = await fetch(
    "https://api.instagram.com/oauth/access_token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
      }),
    }
  );

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    console.error("Token exchange failed:", err);
    return NextResponse.redirect(new URL("/dashboard?instagram=error", baseUrl), 303);
  }

  const tokenData = await tokenRes.json();
  const shortLivedToken = tokenData.access_token;
  const igUserId = tokenData.user_id?.toString();

  // Exchange for long-lived token (60 days)
  const longLived = await exchangeForLongLivedToken(shortLivedToken);
  const expiresAt = new Date(Date.now() + longLived.expires_in * 1000);

  // Get user profile info
  const profileRes = await fetch(
    `https://graph.instagram.com/v21.0/me?fields=username&access_token=${longLived.access_token}`
  );
  const profileData = await profileRes.json();
  const username = profileData.username || "unknown";

  // Save to database
  await upsertInstagramAccount({
    userId,
    instagramUserId: igUserId,
    username,
    accessToken: longLived.access_token,
    tokenExpiresAt: expiresAt,
  });

  return NextResponse.redirect(new URL(`/dashboard?instagram=connected&ig_user=${username}`, baseUrl), 303);
}
