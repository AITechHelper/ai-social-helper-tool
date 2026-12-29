import { clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type { OAuthProvider } from "./oauthState";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}•••@${domain}`;
}

/**
 * The iPhone and Android apps open Instagram/Facebook in the phone's browser, which doesn't
 * have the cookie we set inside the app. Rather than trust the link alone (someone could have
 * sent it to trick a person into connecting their page to the wrong account), ask first.
 */
export async function confirmConnectPage(
  provider: OAuthProvider,
  userId: string,
  code: string,
  state: string
): Promise<NextResponse> {
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const email = user.primaryEmailAddress?.emailAddress;
  const account = email ? maskEmail(email) : "your account";
  const network = provider === "instagram" ? "Instagram" : "Facebook";

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Connect ${network}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1221;color:#fff;font:16px/1.5 system-ui,sans-serif}
main{max-width:22rem;padding:1.5rem}h1{font-size:1.4rem;margin:0 0 .5rem}p{color:#b6c0d4}
button{width:100%;min-height:48px;border:0;border-radius:12px;background:#2563eb;color:#fff;font:600 1rem system-ui}</style></head>
<body><main><h1>Connect ${network}?</h1>
<p>This lets the AI Social Helper account <strong>${escapeHtml(account)}</strong> post to your ${network}.</p>
<p>If that isn't your account, close this page.</p>
<form method="post" action="/api/${provider}/callback">
<input type="hidden" name="code" value="${escapeHtml(code)}">
<input type="hidden" name="state" value="${escapeHtml(state)}">
<button type="submit">Yes, connect ${network}</button></form></main></body></html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
