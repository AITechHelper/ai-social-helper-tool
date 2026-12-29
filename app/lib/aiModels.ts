// The AI models the app uses, in one place. OpenAI retires models about yearly:
// check https://developers.openai.com/api/docs/deprecations and change them here.

/** Post images. */
export const IMAGE_MODEL = "gpt-image-2.6-sunburst";

/** Captions, hashtags, templates and video scripts. */
export const TEXT_MODEL = "gpt-6-luna";

// TEXT_MODEL only accepts a temperature when reasoning is turned off explicitly.
export const TEXT_REASONING = "none" as const;
