// What each kind of post should say, how it should open, and what its photo should show.

export type PostTypeGuidance = { caption: string; image: string };

export function postTypeToGuidance(postType?: string): PostTypeGuidance {
  const t = String(postType || "").toLowerCase();

  if (t.includes("everyday")) {
    return {
      caption:
        "General brand presence post. No specific hook required — write something relatable, human, and on-brand for the niche. Make it feel real and lived-in, not corporate. Do not invent specifics.",
      image:
        "Authentic niche lifestyle scene. High quality, candid energy. Do not invent products or packaging.",
    };
  }

  if (t.includes("promotion") || t.includes("offer")) {
    return {
      caption:
        "Promotion/offer post. If specificRequest is provided, include it exactly — do not soften or change the offer wording. If blank, do NOT invent a discount or date; write bold promotional energy that makes them want to act without a specific deal.",
      image:
        "Promotional energy without inventing product packaging. Show service-in-action or lifestyle cues that feel exciting and urgent.",
    };
  }

  if (t.includes("educational tip") || t.includes("educational")) {
    return {
      caption:
        "Educational tip post. If specificRequest is provided, use it as the core fact/tip — this is verified info from the user, so use it confidently and build around it. If blank: draw from UNIVERSAL TRUTHS about the niche (things that are always true), PRO-LEVEL INSIGHTS (things a real expert would know), or SURPRISING OBSERVATIONS that reframe how the audience sees the topic. Make it genuinely useful and interesting — not watered-down. Do NOT invent specific statistics or company-specific claims.",
      image:
        "Clean, concept-driven visual that reinforces the educational theme. Avoid products/packaging.",
    };
  }

  if (t.includes("hot take")) {
    return {
      caption:
        "Hot take / bold opinion post. Write a strong, opinionated take on the niche that challenges conventional wisdom or says what most people in the industry won't say out loud. This is thought leadership — be direct, confident, and a little provocative. If specificRequest has a take, amplify it. If blank, craft a genuinely bold industry opinion that will stop the scroll. Do NOT hedge, do NOT be lukewarm.",
      image:
        "Bold, high-contrast visual that matches the energy of a strong opinion — dynamic lighting, strong composition, dramatic niche scene. No packaging.",
    };
  }

  if (t.includes("myth buster") || t.includes("myth")) {
    return {
      caption:
        "Myth buster post. Structure: state the myth clearly, then debunk it with confidence. If specificRequest names the myth, use it directly. If blank, choose a common misconception in the niche that the audience would recognize. Be authoritative — you're the one setting the record straight. The hook should name the myth so readers immediately recognize it.",
      image:
        "Bold graphic or conceptual scene that visually represents busting a misconception — contrast imagery, bold framing, strong composition. No packaging.",
    };
  }

  if (t.includes("problem") && t.includes("solution")) {
    return {
      caption:
        "Problem/solution post. Open by naming the pain point in a way that makes the target audience say 'that's me.' If specificRequest describes the problem/solution, use it directly — this is verified from the user. If blank: focus on the most common, most frustrating pain point for this niche's audience and position the business as the clear answer. Do NOT invent specific percentages or guaranteed outcomes unless user provided them.",
      image:
        "Visual hinting at the problem/solution concept — before energy on one side, resolution on the other, or a clean conceptual scene. No products.",
    };
  }

  if (t.includes("announcement")) {
    return {
      caption:
        "Announcement post. If specificRequest has the news, lead with it — make it feel like a moment. If blank, write a bold anticipation-building announcement that gets people excited to follow along. Use exclamation and energy appropriately — this should feel like real news, not a press release.",
      image:
        "Bold branded announcement visual — clean, energetic, on-brand. The announcement lives in the caption; the image should have big energy.",
    };
  }

  if (t.includes("engagement question") || t.includes("engagement")) {
    return {
      caption:
        "Engagement question post. Ask a question so relevant and interesting that the audience can't help but respond. If specificRequest has a question, use it. If blank, craft a question that's niche-specific, a little unexpected, and genuinely sparks debate or curiosity. Avoid generic questions like 'What do you think?' — make it specific and juicy.",
      image:
        "Friendly, warm niche visual or branded layout. Energy should feel inviting and conversational.",
    };
  }

  if (t.includes("seasonal") || t.includes("timely")) {
    return {
      caption:
        "Seasonal/timely post. If specificRequest names the season/event, tie the niche directly to it in a creative, specific way — not just 'happy holidays.' If blank, choose a universally timely angle. Make it feel current and relevant, not just a calendar obligation.",
      image:
        "Themed visual matching the season or moment — warm, atmospheric, conceptual. AI generates a fitting scene without needing real photos.",
    };
  }

  if (t.includes("custom")) {
    return {
      caption:
        "Custom post. Follow specificRequest as the primary instruction — treat it as the user's direct creative brief. If blank, create an engaging general post for the niche.",
      image:
        "Follow specificRequest visually. Stay safe and avoid brands/logos unless style requires generic text.",
    };
  }

  return {
    caption:
      "General brand post. Stay in niche, be engaging, do not invent specifics.",
    image: "High-quality niche visual. No invented products/packaging.",
  };
}

/* ----------------- Caption Structure (Hooks + CTAs) ----------------- */

type CaptionStructure = {
  hookStyle: string;
  hookExamples: string[];
  ctaOptions: string[];
  structureHint: string;
};

export function getCaptionStructure(postType?: string): CaptionStructure {
  const t = String(postType || "").toLowerCase();

  if (t.includes("everyday")) {
    return {
      hookStyle: "Relatable, specific observation — NOT generic",
      hookExamples: [
        "The thing nobody tells you about [niche]...",
        "Real talk:",
        "This is what [niche] actually looks like.",
      ],
      ctaOptions: [
        "Follow for more",
        "Drop a comment if you relate",
        "Save this for later",
        "Tag someone who needs to see this",
      ],
      structureHint:
        "Open with something real and specific that hooks the right audience, share a genuine thought or moment, end with a light CTA that feels natural.",
    };
  }

  if (t.includes("promotion") || t.includes("offer")) {
    return {
      hookStyle: "Punchy urgency or bold value statement — make them feel like they'd be missing out",
      hookExamples: [
        "This deal doesn't last long.",
        "You asked. We delivered.",
        "This is the one you've been waiting for.",
      ],
      ctaOptions: [
        "Grab it before it's gone — link in bio",
        "DM us NOW to lock this in",
        "Don't sleep on this",
        "Book your spot today",
      ],
      structureHint:
        "Lead hard with the value or offer, make the benefit crystal clear, inject urgency, end with a direct call-to-action that drives immediate response.",
    };
  }

  if (t.includes("educational tip") || t.includes("educational")) {
    return {
      hookStyle: "Curiosity-gap or surprising insight opener — make them feel like they're about to learn something they didn't know",
      hookExamples: [
        "Most people get this completely wrong.",
        "Here's what they don't teach you about [niche].",
        "The #1 mistake people make with [niche]:",
      ],
      ctaOptions: [
        "Save this for later",
        "Share with someone who needs this",
        "Bookmark this",
      ],
      structureHint:
        "Open with curiosity, deliver the tip/insight, end with save/share CTA.",
    };
  }

  if (t.includes("hot take")) {
    return {
      hookStyle: "Controversial or bold statement that demands a reaction",
      hookExamples: [
        "Unpopular opinion:",
        "Nobody in [niche] wants to admit this.",
        "I'll say what everyone else is afraid to say:",
      ],
      ctaOptions: [
        "Agree or disagree? Drop it below",
        "Repost if you agree",
        "Tag someone who needs to hear this",
      ],
      structureHint:
        "Lead with the bold take right in the first line — no soft-pedaling. State it clearly, back it up briefly, then invite the audience to react. The goal is a real response, not validation.",
    };
  }

  if (t.includes("myth buster") || t.includes("myth")) {
    return {
      hookStyle: "Call out the myth immediately in the first line",
      hookExamples: [
        "MYTH: [state the common belief]",
        "Everyone thinks [X]. Here's why that's wrong.",
        "Stop believing this about [niche]:",
      ],
      ctaOptions: [
        "Save this — your future self will thank you",
        "Share this with someone who needs it",
        "Follow for more real talk about [niche]",
      ],
      structureHint:
        "State the myth clearly so readers immediately recognize it. Debunk it with confidence and a brief, compelling reason. End with something that makes them want to save or share.",
    };
  }

  if (t.includes("problem") && t.includes("solution")) {
    return {
      hookStyle: "Visceral pain point callout — make them feel seen",
      hookExamples: [
        "If you're sick of dealing with [problem], you're not alone.",
        "Here's why [common struggle] keeps happening — and how to fix it.",
        "The real reason [problem] keeps coming back:",
      ],
      ctaOptions: [
        "DM us — we can help",
        "Ready to fix this for good? Link in bio",
        "Comment 'YES' if this sounds familiar",
      ],
      structureHint:
        "Name the pain point in a way that makes the right people immediately say 'that's me.' Build tension around it, then deliver the solution with confidence. The CTA should feel like relief, not a sales push.",
    };
  }

  if (t.includes("announcement")) {
    return {
      hookStyle: "Bold news drop — make it feel like a moment",
      hookExamples: [
        "It's happening.",
        "We've been working on something big.",
        "Big news:",
      ],
      ctaOptions: [
        "Follow so you don't miss it — link in bio",
        "Comment your questions below",
        "Turn on notifications — this is worth it",
      ],
      structureHint:
        "Open with the moment — make the audience feel like something real is happening. Share the news with energy and specificity. End by directing them to stay connected or take action.",
    };
  }

  if (t.includes("engagement question") || t.includes("engagement")) {
    return {
      hookStyle: "Niche-specific question that's too interesting to scroll past",
      hookExamples: [
        "Hot take: [controversial stance]. Agree or disagree?",
        "What's the one thing about [niche] that nobody ever talks about?",
        "Real question for my [niche] community:",
      ],
      ctaOptions: [
        "Drop your answer in the comments — I read every one",
        "Comment below",
        "Tag someone who'd have a strong opinion on this",
      ],
      structureHint:
        "Ask a question specific enough that it can't be answered with a shrug. Add one line of context or a spicy framing to make answering feel rewarding. The goal is to get real, personal responses in the comments.",
    };
  }

  if (t.includes("seasonal") || t.includes("timely")) {
    return {
      hookStyle: "Timely, specific angle — not just 'happy holidays'",
      hookExamples: [
        "This time of year is [specific feeling/challenge] for [niche] — here's how to handle it.",
        "[Season/Event] means something different when you're in [niche].",
        "While everyone else is [doing seasonal thing], here's what the pros are doing:",
      ],
      ctaOptions: [
        "Book now — spots are going fast",
        "DM us before [event] — we're almost full",
        "Don't wait until the rush — link in bio",
      ],
      structureHint:
        "Make the seasonal angle feel specific and relevant to the niche — not generic. Tie the timing to something real your audience experiences. Create urgency around the moment.",
    };
  }

  if (t.includes("custom")) {
    return {
      hookStyle: "Flexible — match the intent of the specific request",
      hookExamples: ["Adapt fully to what the user describes"],
      ctaOptions: ["Choose based on the content goal and post type"],
      structureHint:
        "Follow the user's specific request as the creative brief. Match the hook style and CTA to the intent described.",
    };
  }

  // Default fallback
  return {
    hookStyle: "Bold, specific opener — no generic filler",
    hookExamples: [
      "Here's something most people don't know about [niche].",
      "Let's talk about something real:",
    ],
    ctaOptions: [
      "Follow for more",
      "Comment your thoughts below",
      "Save this for later",
    ],
    structureHint:
      "Open with something worth stopping for. Deliver real value or a real point of view. End with a CTA that feels earned.",
  };
}
