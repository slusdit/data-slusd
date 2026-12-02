import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HOME_PREFS,
  HOME_SECTIONS,
  moveItem,
  normalizeFavoriteOrder,
  normalizeHomePrefs,
  orderFavorites,
  resolveStartPage,
  setVisible,
  snapshotMetricsFor,
} from "./homePrefs";

describe("normalizeHomePrefs", () => {
  it("gives the defaults for nothing, junk or an array", () => {
    for (const raw of [null, undefined, "x", 5, [], { sections: "no" }]) {
      assert.deepEqual(normalizeHomePrefs(raw), DEFAULT_HOME_PREFS);
    }
  });

  it("keeps the saved order and visibility", () => {
    const prefs = normalizeHomePrefs({
      sections: [
        { id: "favorites", visible: true },
        { id: "snapshot", visible: false },
      ],
      metrics: [{ id: "chronic", visible: false }],
      favoritesStyle: "list",
      greeting: false,
    });
    assert.deepEqual(prefs.sections.slice(0, 2), [
      { id: "favorites", visible: true },
      { id: "snapshot", visible: false },
    ]);
    assert.equal(prefs.metrics[0].id, "chronic");
    assert.equal(prefs.metrics[0].visible, false);
    assert.equal(prefs.favoritesStyle, "list");
    assert.equal(prefs.greeting, false);
  });

  it("drops unknown and repeated ids and adds sections saved before they existed", () => {
    const prefs = normalizeHomePrefs({
      sections: [{ id: "nope" }, { id: "recent" }, { id: "recent", visible: false }, null, "search"],
    });
    assert.equal(prefs.sections.length, HOME_SECTIONS.length);
    assert.deepEqual(prefs.sections[0], { id: "recent", visible: true });
    assert.equal(new Set(prefs.sections.map((s) => s.id)).size, HOME_SECTIONS.length);
    assert.ok(prefs.sections.every((s) => HOME_SECTIONS.some((known) => known.id === s.id)));
  });

  it("is stable when run on its own output", () => {
    const once = normalizeHomePrefs({ sections: [{ id: "categories", visible: false }], favoritesStyle: "list" });
    assert.deepEqual(normalizeHomePrefs(once), once);
    assert.deepEqual(normalizeHomePrefs(JSON.parse(JSON.stringify(once))), once);
  });
});

describe("moveItem and setVisible", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("moves within the list and stops at the ends", () => {
    assert.deepEqual(moveItem(list, "b", -1).map((i) => i.id), ["b", "a", "c"]);
    assert.deepEqual(moveItem(list, "b", 1).map((i) => i.id), ["a", "c", "b"]);
    assert.deepEqual(moveItem(list, "a", -1).map((i) => i.id), ["a", "b", "c"]);
    assert.deepEqual(moveItem(list, "c", 1).map((i) => i.id), ["a", "b", "c"]);
    assert.deepEqual(moveItem(list, "zz", 1).map((i) => i.id), ["a", "b", "c"]);
    assert.deepEqual(list.map((i) => i.id), ["a", "b", "c"]);
  });

  it("changes one toggle", () => {
    const toggles = [
      { id: "x" as const, visible: true },
      { id: "y" as const, visible: true },
    ];
    assert.deepEqual(setVisible(toggles, "y", false), [
      { id: "x", visible: true },
      { id: "y", visible: false },
    ]);
  });
});

describe("favourite order", () => {
  const favorites = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  it("applies the saved order, then the rest as they were", () => {
    assert.deepEqual(orderFavorites(favorites, ["c", "a"]).map((f) => f.id), ["c", "a", "b", "d"]);
    assert.deepEqual(orderFavorites(favorites, []).map((f) => f.id), ["a", "b", "c", "d"]);
  });

  it("ignores ids that are no longer favourites", () => {
    assert.deepEqual(orderFavorites(favorites, ["gone", "d"]).map((f) => f.id), ["d", "a", "b", "c"]);
  });

  it("cleans a saved order", () => {
    assert.deepEqual(normalizeFavoriteOrder(["a", 5, "a", "", null, "b"]), ["a", "b"]);
    assert.deepEqual(normalizeFavoriteOrder("a,b"), []);
    assert.deepEqual(normalizeFavoriteOrder(null), []);
  });
});

describe("snapshotMetricsFor", () => {
  it("gives everyone enrollment only", () => {
    assert.deepEqual(snapshotMetricsFor({ roles: ["TEACHER", "STAFF"] }), ["enrollment"]);
    assert.deepEqual(snapshotMetricsFor({}), ["enrollment"]);
    assert.deepEqual(snapshotMetricsFor(null), []);
  });

  it("adds attendance for school leadership and grades for the grade distribution roles", () => {
    assert.deepEqual(snapshotMetricsFor({ roles: ["PRINCIPAL"] }), ["enrollment", "attendance", "chronic", "dfGrades"]);
    assert.deepEqual(snapshotMetricsFor({ roles: ["DIRECTOR"] }), ["enrollment", "attendance", "chronic"]);
    assert.deepEqual(snapshotMetricsFor({ roles: ["GRADEDISTRIBUTION"] }), ["enrollment", "dfGrades"]);
    assert.deepEqual(snapshotMetricsFor({ admin: true }), ["enrollment", "attendance", "chronic", "dfGrades"]);
  });
});

describe("resolveStartPage", () => {
  const pages = [
    { key: "home", href: "/" },
    { key: "gradedistribution", href: "/gradedistribution" },
    { key: "profile", href: "/profile" },
  ];

  it("prefers the user's choice over the role default", () => {
    assert.equal(resolveStartPage({ user: "profile", role: "gradedistribution" }, pages)?.href, "/profile");
    assert.equal(resolveStartPage({ role: "gradedistribution" }, pages)?.href, "/gradedistribution");
  });

  it("stays on home with no choice, or when home is chosen over a role default", () => {
    assert.equal(resolveStartPage({}, pages), null);
    assert.equal(resolveStartPage({ user: "home", role: "gradedistribution" }, pages), null);
  });

  it("never sends a user to a page they cannot open", () => {
    assert.equal(resolveStartPage({ user: "admin" }, pages), null);
    assert.equal(resolveStartPage({ user: "admin", role: "profile" }, pages)?.href, "/profile");
    assert.equal(resolveStartPage({ user: "https://evil.example", role: null }, pages), null);
  });
});
