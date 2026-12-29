// Instagram and Facebook fetch a post's photo from a public link, so it is
// hosted for ten minutes while they pick it up.
export async function uploadImageTemporarily(base64DataUrl: string): Promise<string> {
  const key = process.env.IMGBB_API_KEY;
  if (!key) throw new Error("Image hosting is not set up (IMGBB_API_KEY is missing).");
  const form = new FormData();
  form.append("key", key);
  form.append("image", base64DataUrl.replace(/^data:image\/[\w+.-]+;base64,/, ""));
  form.append("expiration", "600");
  const res = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body: form });
  if (!res.ok) throw new Error("The photo could not be uploaded. Please try again.");
  const { data } = await res.json();
  // display_url is the image itself; url is a web page around it.
  return data.display_url || data.image?.url || data.url;
}
