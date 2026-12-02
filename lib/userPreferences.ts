import "server-only";

import prisma from "./db";
import { normalizeFavoriteOrder, normalizeHomePrefs, type HomePrefs } from "./homePrefs";

export type UserSettings = {
  home: HomePrefs;
  favoriteOrder: string[];
  /** the user's own start page key, or null when they have not chosen */
  startPage: string | null;
  /** the default for the user's primary role, or null */
  roleStartPage: string | null;
};

/**
 * A user's saved settings, normalized. A user who has never changed anything has no
 * row and gets the defaults. Reads only: nothing is created here.
 */
export async function getUserSettings(user: { id: string; primaryRole?: string | null }): Promise<UserSettings> {
  const [preference, role] = await Promise.all([
    prisma.userPreference.findUnique({
      where: { userId: user.id },
      select: { home: true, favoriteOrder: true, startPage: true },
    }),
    user.primaryRole
      ? prisma.role.findUnique({ where: { role: user.primaryRole }, select: { startPage: true } })
      : null,
  ]);
  return {
    home: normalizeHomePrefs(preference?.home),
    favoriteOrder: normalizeFavoriteOrder(preference?.favoriteOrder),
    startPage: preference?.startPage ?? null,
    roleStartPage: role?.startPage ?? null,
  };
}
