import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sageReceiptAvailability, verifySageReceipt } from "./sage-receipt.server";
import {
  SAGE_RECEIPT_ORIGIN,
  sageReceiptProofFromMessage,
  sageReceiptUrl,
  sageReceiptUsd,
} from "./sage-receipt.display";

const NOW = Date.parse("2026-12-14T01:52:00.000Z");
const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
  "sign",
  "verify",
])) as CryptoKeyPair;
const publicKeySpki = Buffer.from(await crypto.subtle.exportKey("spki", pair.publicKey)).toString(
  "base64",
);
const settings = { ownerUid: "founder-test", publicKeySpki };

function body(overrides: Record<string, unknown> = {}) {
  return {
    aud: "founder-sage-325-v1",
    day: "2026-12-14",
    provider: "verified",
    failures: 2,
    unknownRuns: 1,
    knownCostMicrocents: 28,
    stale: false,
    computedAt: "2026-12-14T01:47:48.598Z",
    peerDenied: true,
    verifiedAt: "2026-12-14T01:50:05.699Z",
    discovery: true,
    separateRoles: true,
    workspaceAndAgencyMatched: true,
    founderApi: true,
    runs: 5,
    costMicrocents: null,
    ...overrides,
  };
}
async function sign(value: unknown, key = pair.privateKey) {
  const bytes = new TextEncoder().encode(typeof value === "string" ? value : JSON.stringify(value));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key, bytes));
  return `${b64url(bytes)}.${b64url(signature)}`;
}
const check = async (value: unknown) =>
  verifySageReceipt("founder-test", await sign(value), settings, NOW);

describe("Founder-only signed Sage status", () => {
  it("is available only to the exact configured founder", () => {
    assert.equal(sageReceiptAvailability("founder-test", settings).available, true);
    assert.equal(sageReceiptAvailability("demo-user", settings).available, false);
    assert.equal(sageReceiptAvailability(undefined, settings).available, false);
    assert.equal(sageReceiptAvailability("founder-test", {}).available, false);
  });

  it("denies other users and missing founder configuration before reading the report", async () => {
    const proof = await sign(body());
    await assert.rejects(verifySageReceipt("demo-user", proof, settings, NOW), /ACCESS_DENIED/);
    await assert.rejects(verifySageReceipt(undefined, proof, settings, NOW), /ACCESS_DENIED/);
    await assert.rejects(
      verifySageReceipt("founder-test", proof, { publicKeySpki }, NOW),
      /ACCESS_DENIED/,
    );
  });

  it("accepts a validly signed report and returns only display fields", async () => {
    assert.deepEqual(await check(body()), {
      ok: true,
      receipt: {
        day: "2026-12-14",
        provider: "verified",
        failures: 2,
        unknownRuns: 1,
        knownCostMicrocents: 28,
        costMicrocents: null,
        runs: 5,
        verifiedAt: "2026-12-14T01:50:05.699Z",
      },
    });
    const priced = await check(body({ unknownRuns: 0, costMicrocents: 28 }));
    assert.equal(priced.ok, true);
  });

  it("rejects a report signed by any key other than the pinned one", async () => {
    const proof = await sign(body());
    assert.deepEqual(
      await verifySageReceipt("founder-test", proof, { ownerUid: "founder-test" }, NOW),
      {
        ok: false,
      },
    );
  });

  it("rejects tampered, malformed and oversized reports", async () => {
    const proof = await sign(body());
    const [payload, signature] = proof.split(".") as [string, string];
    const other = b64url(new TextEncoder().encode(JSON.stringify(body({ failures: 0 }))));
    for (const bad of [
      `${other}.${signature}`,
      payload,
      `${payload}.`,
      `${payload}.${signature}.x`,
      `${payload}.${signature.slice(0, 20)}`,
      `${payload}=.${signature}`,
      "",
      `${"A".repeat(2049)}.${signature}`,
      42,
      null,
    ]) {
      assert.deepEqual(await verifySageReceipt("founder-test", bad, settings, NOW), { ok: false });
    }
    assert.deepEqual(await check("not json"), { ok: false });
  });

  it("requires the exact schema with no extra or missing fields", async () => {
    assert.equal((await check(body({ extra: 1 }))).ok, false);
    assert.equal((await check(body({ aud: "other" }))).ok, false);
    const { runs: _runs, ...missing } = body();
    assert.equal((await check(missing)).ok, false);
  });

  it("requires all five verification flags to be true", async () => {
    for (const flag of [
      "peerDenied",
      "discovery",
      "separateRoles",
      "workspaceAndAgencyMatched",
      "founderApi",
    ]) {
      assert.equal((await check(body({ [flag]: false }))).ok, false, flag);
    }
  });

  it("rejects reports older than 10 minutes, more than 60 seconds ahead, or for another day", async () => {
    assert.equal((await check(body({ verifiedAt: "2026-12-14T01:41:59.000Z" }))).ok, false);
    assert.equal((await check(body({ verifiedAt: "2026-12-14T01:42:01.000Z" }))).ok, true);
    assert.equal((await check(body({ verifiedAt: "2026-12-14T01:53:01.000Z" }))).ok, false);
    assert.equal((await check(body({ verifiedAt: "2026-12-14T01:52:59.000Z" }))).ok, true);
    assert.equal((await check(body({ computedAt: "2026-12-14T01:53:01.000Z" }))).ok, false);
    assert.equal((await check(body({ day: "2026-12-13" }))).ok, false);
    assert.equal((await check(body({ stale: true }))).ok, false);
    for (const bad of ["2026-13-45T00:00:00.000Z", "yesterday", "2026-12-14", 1797213005699]) {
      assert.equal((await check(body({ verifiedAt: bad }))).ok, false);
      assert.equal((await check(body({ computedAt: bad }))).ok, false);
    }
  });

  it("rejects unknown suppliers, unsafe counts and runs outside 2 to 5", async () => {
    assert.equal((await check(body({ provider: "live" }))).ok, false);
    for (const field of ["failures", "unknownRuns", "knownCostMicrocents"]) {
      for (const bad of [-1, 1.5, 2 ** 53, "2", null]) {
        assert.equal((await check(body({ [field]: bad }))).ok, false, `${field} ${bad}`);
      }
    }
    for (const runs of [1, 6, 0, 2.5]) assert.equal((await check(body({ runs }))).ok, false);
    for (const runs of [2, 5]) assert.equal((await check(body({ runs }))).ok, true);
  });

  it("never accepts a missing price shown as zero, or a hidden total", async () => {
    assert.equal((await check(body({ unknownRuns: 1, costMicrocents: 0 }))).ok, false);
    assert.equal((await check(body({ unknownRuns: 1, costMicrocents: 28 }))).ok, false);
    assert.equal((await check(body({ unknownRuns: 0, costMicrocents: null }))).ok, false);
    assert.equal((await check(body({ unknownRuns: 0, costMicrocents: -1 }))).ok, false);
  });

  it("opens only the pinned page and accepts messages only from that window and origin", () => {
    assert.equal(
      sageReceiptUrl("https://hq.myusalocal.com"),
      "https://ugotleads-staging-e7wwc3no4-starrileys-projects.vercel.app/#hq=https%3A%2F%2Fhq.myusalocal.com",
    );
    const opened = {};
    const data = { type: "sage-receipt", proof: "a.b" };
    const from = (o: Partial<{ source: unknown; origin: string; data: unknown }>) =>
      sageReceiptProofFromMessage(
        { source: opened, origin: SAGE_RECEIPT_ORIGIN, data, ...o },
        opened,
      );
    assert.equal(from({}), "a.b");
    assert.equal(from({ source: {} }), null);
    assert.equal(from({ origin: "https://app.ugotleads.io" }), null);
    assert.equal(from({ origin: `${SAGE_RECEIPT_ORIGIN}.evil.com` }), null);
    assert.equal(from({ data: { type: "other", proof: "a.b" } }), null);
    assert.equal(from({ data: { type: "sage-receipt", proof: 5 } }), null);
    assert.equal(from({ data: null }), null);
    assert.equal(
      sageReceiptProofFromMessage({ source: null, origin: SAGE_RECEIPT_ORIGIN, data }, null),
      null,
    );
  });

  it("shows cost divided by 100000 with five decimals", () => {
    assert.equal(sageReceiptUsd(28), "$0.00028");
    assert.equal(sageReceiptUsd(0), "$0.00000");
  });
});
