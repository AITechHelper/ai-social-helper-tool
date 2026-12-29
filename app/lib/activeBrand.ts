import type { Brand } from "./composePost";

export type ActiveBrand = Brand & { profileId?: string };

/** The brand profile in use, as kept on this device. */
export function readActiveBrand(): ActiveBrand {
  try {
    const p = JSON.parse(localStorage.getItem("ath_active_brand_profile") || "{}");
    return {
      profileId: p.profileId,
      name: p.profileName || p.name,
      primaryColor: p.primaryColor,
      secondaryColor: p.secondaryColor,
      logoBase64: p.logoBase64,
      website: p.website,
      phone: p.phone,
    };
  } catch {
    return {};
  }
}
