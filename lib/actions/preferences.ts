"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/db";
import { getSessionUser } from "@/lib/authGuard";
import { normalizeFavoriteOrder, normalizeHomePrefs } from "@/lib/homePrefs";
import { navPagesFor } from "@/lib/navPages";

export type SaveSettingsResult = { ok: true } | { ok: false; error: string };

/**
 * Save the signed-in user's own home page layout, favourite order and start page.
 *
 * Always writes the session user's row, never an id from the caller. What arrives is
 * normalized, so unknown sections or cards cannot be stored, and a start page is kept
 * only if it is one of the pages this user's roles allow. While an admin is emulating
 * someone the session is that person's, so saving is refused: looking at a user's
 * home page must not rearrange it.
 */
export async function saveHomeSettings(input: {
  home?: unknown;
  favoriteOrder?: unknown;
  /** nav page key, "home", or null to follow the role default */
  startPage?: unknown;
}): Promise<SaveSettingsResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  if (user.isEmulating) return { ok: false, error: "Settings cannot be changed while emulating another user." };

  const data: { home?: object; favoriteOrder?: string[]; startPage?: string | null } = {};
  if (input.home !== undefined) data.home = normalizeHomePrefs(input.home);
  if (input.favoriteOrder !== undefined) data.favoriteOrder = normalizeFavoriteOrder(input.favoriteOrder);
  if (input.startPage !== undefined) {
    const allowed = navPagesFor(user).map((page) => page.key);
    if (input.startPage === null || input.startPage === "") data.startPage = null;
    else if (typeof input.startPage === "string" && allowed.includes(input.startPage)) data.startPage = input.startPage;
    else return { ok: false, error: "That start page is not available to you." };
  }

  try {
    await prisma.userPreference.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
  } catch (error) {
    console.error("Saving home settings failed:", error);
    return { ok: false, error: "Your settings could not be saved. Try again." };
  }
  revalidatePath("/");
  return { ok: true };
}

/** Put every home setting back to the defaults (the row stays, emptied). */
export async function resetHomeSettings(): Promise<SaveSettingsResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  if (user.isEmulating) return { ok: false, error: "Settings cannot be changed while emulating another user." };
  try {
    await prisma.userPreference.deleteMany({ where: { userId: user.id } });
  } catch (error) {
    console.error("Resetting home settings failed:", error);
    return { ok: false, error: "Your settings could not be reset. Try again." };
  }
  revalidatePath("/");
  return { ok: true };
}
