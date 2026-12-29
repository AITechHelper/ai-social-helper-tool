"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveToDevice } from "../lib/saveToDevice";
import { useTokenBalance } from "../lib/useTokenBalance";
import { useToast } from "../_components/ToastProvider";
import OutOfTokensModal from "../_components/OutOfTokensModal";
import { useInstagram } from "../lib/useInstagram";
import { useFacebook } from "../lib/useFacebook";
import { composePost } from "../lib/composePost";
import { readActiveBrand, type ActiveBrand } from "../lib/activeBrand";
import {
  FORMATS, LAYOUT_CHOICES, layoutForStyle, layoutHasHeadline, layoutNeedsPhoto, type PostFormat,
} from "../lib/brandLook";
import "./post.css";

type Draft = {
  postId: string;
  photo: string; // clean: no words or logo
  headline: string;
  caption: string;
  hashtags: string;
  scene: string;
  style: string;
  format: PostFormat;
  refineTicket?: string;
  refined?: boolean;
  imageError?: string;
  saved?: boolean;
};

type Phase = "starting" | "making" | "ready" | "failed" | "missing";

const STEPS = ["Writing your caption", "Setting up the photo", "Taking the photo", "Adding your brand", "Still working on it"];
const STEP_SECONDS = [0, 8, 16, 45, 75];

const draftKey = (genId: string) => `postDraft:${genId}`;

function keepDraft(genId: string, draft: Draft) {
  try {
    sessionStorage.setItem(draftKey(genId), JSON.stringify(draft));
  } catch {
    // Full: older drafts are already saved to the account, so make room and retry.
    try {
      Object.keys(sessionStorage).filter((k) => k.startsWith("postDraft:")).forEach((k) => sessionStorage.removeItem(k));
      sessionStorage.setItem(draftKey(genId), JSON.stringify(draft));
    } catch {}
  }
}

function readDraft(genId: string): Draft | null {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(genId)) || "null");
  } catch {
    return null;
  }
}

async function callGenerate(body: object) {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.result) {
    const message = typeof data?.error === "string" ? data.error : "This took too long or the connection dropped. Please try again.";
    throw Object.assign(new Error(message), { status: res.status });
  }
  return data.result;
}

export default function PostPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const tokens = useTokenBalance();
  const instagram = useInstagram();
  const facebook = useFacebook();

  const params = useRef(new URLSearchParams());
  const started = useRef(false);
  const [brand, setBrand] = useState<ActiveBrand>({});
  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState<"" | "photo" | "instagram" | "facebook">("");
  const [posted, setPosted] = useState<Record<string, boolean>>({});
  const [change, setChange] = useState("");
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
  const [showOutOfTokens, setShowOutOfTokens] = useState(false);

  const update = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  /* ---- Make the post ---- */

  const generate = useCallback(async () => {
    const q = params.current;
    const get = (key: string) => q.get(key) || undefined;
    const active = readActiveBrand();
    setPhase("making");
    setError("");
    try {
      const style = get("imageStyle") ?? "branding_text_photo";
      const result = await callGenerate({
        requestId: get("genId"),
        niche: get("niche"),
        audience: get("audience"),
        tone: get("tone"),
        goal: get("postType") ?? get("goal"),
        specificRequest: get("specificRequest"),
        captionLength: get("captionLength"),
        hashtagCount: Number(q.get("hashtagCount") ?? 12),
        callToAction: get("callToAction"),
        imageStyle: style,
        primaryColor: get("primaryColor") ?? active.primaryColor,
        secondaryColor: get("secondaryColor") ?? active.secondaryColor,
        pillarType: get("pillarType"),
        userThought: get("userThought"),
        imageDescription: get("imageDescription"),
        photoAssetId: get("mediaAssetId"),
        profileId: active.profileId,
        dayContext: get("title") ? { day: get("day"), title: get("title"), detail: get("detail") } : null,
      });
      setDraft({
        postId: `${Date.now()}`,
        photo: result.imageBase64 || "",
        headline: result.headline || "",
        caption: result.caption,
        hashtags: result.hashtags || "",
        scene: result.scene || "",
        style,
        format: "portrait",
        refineTicket: result.refineTicket,
        imageError: result.imageError,
      });
      setPhase("ready");
      window.scrollTo(0, 0);
    } catch (err: any) {
      if (err?.status === 403) setShowOutOfTokens(true);
      setError(err?.message || "Something went wrong. Please try again.");
      setPhase("failed");
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = new URLSearchParams(window.location.search);
    params.current = q;
    const stored = readActiveBrand();
    setBrand({
      ...stored,
      primaryColor: q.get("primaryColor") || stored.primaryColor,
      secondaryColor: q.get("secondaryColor") || stored.secondaryColor,
    });
    const kept = q.get("genId") ? readDraft(q.get("genId")!) : null;
    if (kept) {
      setDraft(kept);
      setPhase("ready");
      return;
    }
    if (q.get("autogen") !== "1" || !q.get("niche")) {
      setPhase("missing");
      return;
    }
    // A reload shouldn't make, and charge for, a second post.
    q.delete("autogen");
    window.history.replaceState(window.history.state, "", `/post?${q.toString()}`);
    generate();
  }, [generate]);

  // Clock for the waiting screen
  useEffect(() => {
    if (phase !== "making") return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [phase]);

  /* ---- Draw the finished image whenever something on it changes ---- */

  const layout = layoutForStyle(draft?.style);
  const canDraw = !!draft && (!!draft.photo || !layoutNeedsPhoto(layout));

  useEffect(() => {
    if (!draft || !canDraw) { setImage(""); return; }
    let stale = false;
    const timer = setTimeout(() => {
      composePost({ photo: draft.photo, style: draft.style, headline: draft.headline, brand, format: draft.format })
        .then((url) => { if (!stale) setImage(url); })
        .catch((err) => { if (!stale) addToast(err?.message || "The image couldn't be drawn.", "error"); });
    }, 120);
    return () => { stale = true; clearTimeout(timer); };
  }, [draft?.photo, draft?.style, draft?.headline, draft?.format, brand, canDraw, addToast]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Save to the account, now and after every edit ---- */

  const savedOnce = useRef(false);
  const pendingSave = useRef<(() => void) | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!draft || (canDraw && !image)) return;
    const q = params.current;
    const genId = q.get("genId");
    if (genId) keepDraft(genId, { ...draft, saved: draft.saved || savedOnce.current });
    const save = () => {
      pendingSave.current = null;
      saveQueue.current = saveQueue.current.then(async () => {
        setSaveState("saving");
        const edits = {
          caption: draft.caption, hashtags: draft.hashtags, imageStyle: draft.style,
          hasImage: !!image, ...(image ? { imageBase64: image } : {}),
        };
        const isNew = !savedOnce.current && !draft.saved;
        const day = q.get("day");
        const now = new Date();
        const res = await fetch(isNew ? "/api/posts" : `/api/posts/${draft.postId}`, {
          method: isNew ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(isNew ? {
            ...edits,
            id: draft.postId,
            profileId: readActiveBrand().profileId,
            postType: q.get("postType") ?? "",
            tone: q.get("tone") ?? "",
            niche: q.get("niche") ?? "",
            audience: q.get("audience") ?? "",
            ...(day ? {
              calendarDay: parseInt(day),
              month: `${q.get("year") || now.getFullYear()}-${String(q.get("month") || now.getMonth() + 1).padStart(2, "0")}`,
            } : {}),
            createdAt: now.toISOString(),
          } : edits),
        }).catch(() => null);
        if (!res?.ok) { setSaveState("error"); return; }
        if (isNew) {
          savedOnce.current = true;
          if (genId) keepDraft(genId, { ...draft, saved: true });
        }
        setSaveState("saved");
      });
    };
    pendingSave.current = save;
    const timer = setTimeout(save, savedOnce.current || draft.saved ? 900 : 0);
    return () => clearTimeout(timer);
  }, [draft, image, canDraw]);

  // Leaving right after an edit still saves it.
  useEffect(() => () => pendingSave.current?.(), []);

  /* ---- Actions ---- */

  async function changePhoto() {
    if (!draft || !change.trim() || busy) return;
    setBusy("photo");
    try {
      const result = await callGenerate({ refinementText: change.trim(), refineTicket: draft.refineTicket, photo: draft.photo });
      update({ photo: result.imageBase64, refined: true });
      setChange("");
      addToast("Photo changed", "success");
    } catch (err: any) {
      addToast(err.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function retryPhoto() {
    if (!draft || busy) return;
    setBusy("photo");
    try {
      const q = params.current;
      const result = await callGenerate({
        retryScene: draft.scene || "A real moment at work", niche: q.get("niche"), audience: q.get("audience"),
        tone: q.get("tone"), imageStyle: draft.style, primaryColor: brand.primaryColor, secondaryColor: brand.secondaryColor,
      });
      update({ photo: result.imageBase64, refineTicket: result.refineTicket, imageError: undefined });
    } catch (err: any) {
      if (err?.status === 403) setShowOutOfTokens(true);
      addToast(err.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function publish(where: "instagram" | "facebook") {
    if (!draft || !image || busy || posted[where]) return;
    setBusy(where);
    try {
      await (where === "instagram" ? instagram : facebook).publish(image, draft.caption, draft.hashtags);
      setPosted((p) => ({ ...p, [where]: true }));
      addToast(where === "instagram" ? `Posted to @${instagram.username}` : "Posted to your Facebook page", "success");
    } catch (err: any) {
      addToast(err?.message || "That didn't post. Please try again.", "error");
    } finally {
      setBusy("");
    }
  }

  async function copyWords() {
    if (!draft) return;
    const words = [draft.caption, draft.hashtags].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(words);
      addToast("Caption and hashtags copied", "success");
    } catch {
      addToast("Copying isn't allowed here. Press and hold the caption to copy it.", "error");
    }
  }

  async function download() {
    if (!image || !draft) return;
    try {
      await saveToDevice(image, `post-${draft.postId}.jpg`);
      addToast("Image saved", "success");
    } catch {
      addToast("The image couldn't be saved. Please try again.", "error");
    }
  }

  /* ---- Screens ---- */

  const q = params.current;
  const again = q.get("returnTo") === "calendar" || q.get("day") ? "/calendar" : "/generator";
  const step = STEP_SECONDS.filter((s) => seconds >= s).length - 1;

  if (phase === "starting" || phase === "making") {
    return (
      <main className="post-page post-wait" aria-busy="true">
        <div className="post-spinner" />
        <h1>{STEPS[step]}…</h1>
        <p role="status">Keep this screen open. This can take a couple of minutes.</p>
      </main>
    );
  }

  if (phase === "missing" || phase === "failed" || !draft) {
    const missing = phase === "missing";
    return (
      <main className="post-page post-wait">
        <h1>{missing ? "Nothing to show here" : "That didn't work"}</h1>
        <p>{missing ? "Finished posts are saved in your gallery." : error}</p>
        <div className="post-row">
          {missing
            ? <Link className="post-btn primary" href="/gallery">Open gallery</Link>
            : <button className="post-btn primary" onClick={generate}>Try again</button>}
          <button className="post-btn" onClick={() => router.push(again)}>{again === "/calendar" ? "Back to calendar" : "New post"}</button>
        </div>
        <OutOfTokensModal isOpen={showOutOfTokens} onClose={() => setShowOutOfTokens(false)} tokensUsed={tokens.tokensUsed} totalTokens={tokens.totalMonthlyTokens} />
      </main>
    );
  }

  const isStory = draft.format === "stories";
  const publishButton = (where: "instagram" | "facebook", label: string) => (
    <button className={`post-btn ${where}`} disabled={!image || !!busy || posted[where] || isStory} onClick={() => publish(where)}>
      {posted[where] ? `Posted to ${label} ✓` : busy === where ? "Posting…" : `Post to ${label}`}
    </button>
  );

  return (
    <main className="post-page">
      <header className="post-head">
        <h1>Your post</h1>
        <span className={`post-save ${saveState}`} role="status">
          {{ "": "", saving: "Saving…", saved: "Saved to gallery", error: "Not saved" }[saveState]}
        </span>
      </header>

      <div className="post-cols">
        <section className="post-visual" aria-label="Image">
          <div className="post-image" style={{ aspectRatio: `${FORMATS[draft.format].w} / ${FORMATS[draft.format].h}` }}>
            {image && <img src={image} alt={`Your post image${draft.headline ? `: ${draft.headline}` : ""}`} />}
            {!canDraw && !busy && (
              <div className="post-noimage">
                <p>{draft.imageError || "This look needs a photo."}</p>
                <button className="post-btn primary" onClick={retryPhoto}>{draft.imageError ? "Try the photo again" : "Make a photo (1 token)"}</button>
              </div>
            )}
            {busy === "photo" && <div className="post-cover"><div className="post-spinner" /><span>Working on the photo…</span></div>}
          </div>

          <div className="post-chips" role="group" aria-label="Look">
            {LAYOUT_CHOICES.map((c) => (
              <button key={c.style} aria-pressed={layout === c.layout} onClick={() => update({ style: c.style })}>{c.label}</button>
            ))}
          </div>
          <div className="post-chips small" role="group" aria-label="Shape">
            {(Object.keys(FORMATS) as PostFormat[]).map((f) => (
              <button key={f} aria-pressed={draft.format === f} onClick={() => update({ format: f })}>{FORMATS[f].label} {FORMATS[f].hint}</button>
            ))}
          </div>
        </section>

        <section className="post-words" aria-label="Words">
          {layoutHasHeadline(layout) && (
            <label className="post-field">
              <span>Words on the image</span>
              <input value={draft.headline} maxLength={70} onChange={(e) => update({ headline: e.target.value })} />
            </label>
          )}
          <label className="post-field">
            <span>Caption</span>
            <textarea rows={6} value={draft.caption} onChange={(e) => update({ caption: e.target.value })} />
          </label>
          <label className="post-field">
            <span>Hashtags</span>
            <textarea rows={3} value={draft.hashtags} onChange={(e) => update({ hashtags: e.target.value })} />
          </label>

          {draft.photo && layoutNeedsPhoto(layout) && draft.refineTicket && !draft.refined && (
            <div className="post-field">
              <label htmlFor="photo-change"><span>Change the photo (one free change)</span></label>
              <div className="post-inline">
                <input id="photo-change" value={change} placeholder="Make it early morning" onChange={(e) => setChange(e.target.value)} />
                <button className="post-btn" disabled={!change.trim() || !!busy} onClick={changePhoto}>Change</button>
              </div>
            </div>
          )}

          <div className="post-actions">
            {instagram.connected && publishButton("instagram", "Instagram")}
            {facebook.connected && publishButton("facebook", "Facebook")}
            {isStory && (instagram.connected || facebook.connected) && <p>Story shape is for saving and adding to your story yourself. Pick another shape to post from here.</p>}
            {!instagram.connected && !instagram.isLoading && !facebook.connected && !facebook.isLoading && (
              <Link className="post-btn primary" href="/dashboard">Connect Instagram or Facebook to post</Link>
            )}
            <div className="post-row">
              <button className="post-btn" disabled={!image} onClick={download}>Save image</button>
              <button className="post-btn" onClick={copyWords}>Copy caption</button>
            </div>
            <Link className="post-btn quiet" href={again}>{again === "/calendar" ? "Back to calendar" : "Make another post"}</Link>
          </div>
        </section>
      </div>
      <OutOfTokensModal isOpen={showOutOfTokens} onClose={() => setShowOutOfTokens(false)} tokensUsed={tokens.tokensUsed} totalTokens={tokens.totalMonthlyTokens} />
    </main>
  );
}
