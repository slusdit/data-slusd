import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GATED_PAGES, normalizePageRoles, pageRolesFor, resolvePageRoles, userCanOpenPage } from "./pageAccess";
import { userCanAccessAI, userCanUploadIep, userCanUploadRfep } from "./authorization";
import { navPagesFor } from "./navPages";

describe("defaults", () => {
  it("put Interventions behind the INTERVENTIONS role only", () => {
    assert.deepEqual(resolvePageRoles(null).interventions, ["INTERVENTIONS"]);
    assert.equal(userCanOpenPage({ roles: ["INTERVENTIONS"] }, "interventions"), true);
    assert.equal(userCanOpenPage({ roles: ["PRINCIPAL"] }, "interventions"), false);
    assert.equal(userCanOpenPage({ roles: ["TEACHER"] }, "interventions"), false);
  });

  it("keep the other pages as they were", () => {
    assert.equal(userCanOpenPage({ roles: ["PRINCIPAL"] }, "gradedistribution"), true);
    assert.equal(userCanOpenPage({ roles: ["GRADEDISTRIBUTION"] }, "gradedistribution"), true);
    assert.equal(userCanOpenPage({ roles: ["ASSESSMENT"] }, "assessment"), true);
    assert.equal(userCanUploadIep({ roles: ["SPED"] }), true);
    assert.equal(userCanUploadIep({ roles: ["IEPUPLOAD"] }), true);
    assert.equal(userCanUploadIep({ roles: ["TEACHER"] }), false);
    assert.equal(userCanUploadRfep({ roles: ["RFEPUPLOAD"] }), true);
    assert.equal(userCanAccessAI({ roles: ["AIQUERY"] }), true);
    assert.equal(userCanAccessAI({ roles: ["PRINCIPAL"] }), false);
  });
});

describe("userCanOpenPage", () => {
  it("always lets admins in, even when a page has no roles", () => {
    const pageRoles = { interventions: [] };
    assert.equal(userCanOpenPage({ admin: true, pageRoles }, "interventions"), true);
    assert.equal(userCanOpenPage({ roles: ["SUPERADMIN"], pageRoles }, "interventions"), true);
    assert.equal(userCanOpenPage({ roles: ["INTERVENTIONS"], pageRoles }, "interventions"), false);
    assert.equal(userCanOpenPage(null, "interventions"), false);
  });

  it("uses the saved roles in place of the default for that page only", () => {
    const user = { roles: ["PRINCIPAL"], pageRoles: { interventions: ["PRINCIPAL", "COUNSELOR"] } };
    assert.equal(userCanOpenPage(user, "interventions"), true);
    assert.deepEqual(pageRolesFor(user, "interventions"), ["PRINCIPAL", "COUNSELOR"]);
    // the default no longer applies once a choice is saved
    assert.equal(userCanOpenPage({ roles: ["INTERVENTIONS"], pageRoles: user.pageRoles }, "interventions"), false);
    // a page with no saved choice keeps its default
    assert.equal(userCanOpenPage(user, "gradedistribution"), true);
    assert.equal(userCanOpenPage(user, "assessment"), false);
  });

  it("drives the page list in search and the menu", () => {
    const keys = (user: Parameters<typeof navPagesFor>[0]) => navPagesFor(user).map((page) => page.key);
    assert.equal(keys({ roles: ["PRINCIPAL"] }).includes("interventions"), false);
    assert.equal(keys({ roles: ["PRINCIPAL"], pageRoles: { interventions: ["PRINCIPAL"] } }).includes("interventions"), true);
    assert.equal(keys({ roles: ["AIQUERY"], pageRoles: { "ai-query": [] } }).includes("ai-query"), false);
  });

  it("still keeps a classroom-level user out of the query builders", () => {
    assert.equal(userCanAccessAI({ roles: ["TEACHER"], dataScope: "classroom", pageRoles: { "ai-query": ["TEACHER"] } }), false);
  });
});

describe("normalizePageRoles", () => {
  it("keeps known pages and well-formed role names, once each, sorted", () => {
    assert.deepEqual(
      normalizePageRoles({ interventions: ["PRINCIPAL", "INTERVENTIONS", "PRINCIPAL", "bad role", 7], nonsense: ["X"], assessment: "ASSESSMENT" }),
      { interventions: ["INTERVENTIONS", "PRINCIPAL"] }
    );
    assert.deepEqual(normalizePageRoles(null), {});
    assert.deepEqual(normalizePageRoles([1, 2]), {});
    assert.deepEqual(normalizePageRoles({ interventions: [] }), { interventions: [] });
  });
});

describe("resolvePageRoles", () => {
  it("lists every gated page, saved choice first", () => {
    const resolved = resolvePageRoles({ interventions: [] });
    assert.deepEqual(Object.keys(resolved).sort(), GATED_PAGES.map((page) => page.key).sort());
    assert.deepEqual(resolved.interventions, []);
    assert.deepEqual(resolved["iep-upload"], ["SPED", "IEPUPLOAD"]);
  });
});
