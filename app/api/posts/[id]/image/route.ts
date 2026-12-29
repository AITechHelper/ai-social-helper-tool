import { auth } from "@clerk/nextjs/server";
import { getPostImage, getPostImageTag } from "../../../../lib/posts";

// GET /api/posts/[id]/image: one post's photo, only for its owner
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return new Response(null, { status: 401 });
  try {
    const { id } = await params;
    const tag = await getPostImageTag(userId, id);
    if (!tag) return new Response(null, { status: 404 });
    const headers = { ETag: `"${tag}"`, "Cache-Control": "private, no-cache" };
    if (request.headers.get("if-none-match")?.includes(tag)) return new Response(null, { status: 304, headers });

    const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec((await getPostImage(userId, id)) ?? "");
    if (!match) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(Buffer.from(match[2], "base64")), {
      headers: { ...headers, "Content-Type": match[1], "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    console.error("Error loading post photo:", error);
    return new Response(null, { status: 500 });
  }
}
