// The AI models the app uses, in one place. OpenAI retires models about yearly:
// check https://developers.openai.com/api/docs/deprecations and change them here.

/** Post images. */
export const IMAGE_MODEL = "gpt-image-2.6-sunburst";

/** Captions, hashtags, templates and video scripts. */
export const TEXT_MODEL = "gpt-6-luna";

// TEXT_MODEL only accepts a temperature when reasoning is turned off explicitly.
export const TEXT_REASONING = "none" as const;

/**
 * How finely photos are rendered: "low", "medium", "high" and up. Each step up
 * costs more per photo and takes longer, so change it with the plan prices in mind.
 */
export const IMAGE_QUALITY = "medium" as const;

/** Photos are made 4:5, the tallest shape a feed post shows in full. */
export const IMAGE_SIZE = "1024x1280";
