"use client";

import { useState } from "react";
import { getImage } from "../lib/imageStorage";

/** A saved post's photo. Loads as it scrolls into view; older posts fall back to this device's copy. */
export default function PostImage({ id, alt, style, fallback = null }: {
  id: string; alt: string; style?: React.CSSProperties; fallback?: React.ReactNode;
}) {
  const [src, setSrc] = useState<string | null>(`/api/posts/${encodeURIComponent(id)}/image`);
  if (!src) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={style}
      onError={async () => setSrc(src.startsWith("data:") ? null : await getImage(id))}
    />
  );
}
