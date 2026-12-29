import { NextRequest, NextResponse } from "next/server";
import { oauthCookieName, readOAuthState } from "../../../lib/oauthState";
import { confirmConnectPage } from "../../../lib/oauthConfirm";
import { upsertFacebookPage } from "../../../lib/facebook";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://aitechhelper-tool.vercel.app";

// GET /api/facebook/callback — handle OAuth callback from Facebook
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      console.error("Facebook OAuth error:", error, searchParams.get("error_description"));
      return NextResponse.redirect(
        new URL("/dashboard?facebook=denied", baseUrl)
      );
    }

    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/dashboard?facebook=error", baseUrl)
      );
    }

    const issued = readOAuthState(state, "facebook");
    if (!issued) {
      return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl));
    }

    // Same browser that started the connection: finish. Otherwise ask first.
    if (request.cookies.get(oauthCookieName("facebook"))?.value !== issued.nonce) {
      return await confirmConnectPage("facebook", issued.userId, code, state);
    }

    return await finishConnect(issued.userId, code);
  } catch (error) {
    console.error("Facebook callback error:", error);
    return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl));
  }
}

// POST /api/facebook/callback — the "Yes, connect" button on the confirmation page
export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const code = String(form.get("code") ?? "");
    const issued = readOAuthState(String(form.get("state") ?? ""), "facebook");
    if (!code || !issued) {
      return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl), 303);
    }
    return await finishConnect(issued.userId, code);
  } catch (error) {
    console.error("Facebook callback error:", error);
    return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl), 303);
  }
}

// Trade the one-time code for a token and save the connection.
async function finishConnect(userId: string, code: string): Promise<NextResponse> {
  const appId = process.env.META_APP_ID!;
  const appSecret = process.env.META_APP_SECRET!;
  const redirectUri = `${baseUrl}/api/facebook/callback`;

  // Exchange code for user access token
  const tokenRes = await fetch(
    `https://graph.facebook.com/v21.0/oauth/access_token` +
    `?client_id=${appId}` +
    `&client_secret=${appSecret}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&code=${code}`
  );

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    console.error("Facebook token exchange failed:", err);
    return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl), 303);
  }

  const tokenData = await tokenRes.json();
  const shortLivedToken = tokenData.access_token;

  // Exchange short-lived token for long-lived token (60 days)
  // Page access tokens derived from a long-lived user token are non-expiring
  const longLivedRes = await fetch(
    `https://graph.facebook.com/v21.0/oauth/access_token` +
    `?grant_type=fb_exchange_token` +
    `&client_id=${appId}` +
    `&client_secret=${appSecret}` +
    `&fb_exchange_token=${shortLivedToken}`
  );

  if (!longLivedRes.ok) {
    const err = await longLivedRes.text();
    console.error("Facebook long-lived token exchange failed:", err);
    return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl), 303);
  }

  const longLivedData = await longLivedRes.json();
  const userAccessToken = longLivedData.access_token;

  // Get the user's pages
  const pagesRes = await fetch(
    `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&access_token=${userAccessToken}`
  );

  if (!pagesRes.ok) {
    const err = await pagesRes.text();
    console.error("Failed to fetch Facebook pages:", err);
    return NextResponse.redirect(new URL("/dashboard?facebook=error", baseUrl), 303);
  }

  const pagesData = await pagesRes.json();
  const pages = pagesData.data;

  if (!pages || pages.length === 0) {
    console.error("No Facebook pages found for user. Full response:", JSON.stringify(pagesData));
    return NextResponse.redirect(new URL("/dashboard?facebook=error&reason=no_pages", baseUrl), 303);
  }

  // Use the first page (most users have one main page)
  const page = pages[0];
  const pageId = page.id;
  const pageName = page.name;
  const pageAccessToken = page.access_token; // Page tokens don't expire if user token is long-lived

  // Save to database
  await upsertFacebookPage({
    userId,
    pageId,
    pageName,
    pageAccessToken,
  });

  return NextResponse.redirect(new URL(`/dashboard?facebook=connected&fb_page=${encodeURIComponent(pageName)}`, baseUrl), 303);
}
