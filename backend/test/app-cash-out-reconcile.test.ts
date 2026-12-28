/** Issue #249: provider manual "check again" route for a confirming cash-out. */
import "./testConfigEnv.js";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Account, Keypair, rpc } from "@stellar/stellar-sdk";

import { buildBalancePaymentTransaction } from "../src/payments/stellar.js";
import { insertCashOutSync } from "../src/db/cashOuts.js";
import { closeDatabase, openTestDatabase, seedProviderProfile, sessionJwt } from "./helpers.js";
import { createTestApp } from "./appHelper.js";

const FAKE_USDC = {
  code: "USDC",
  issuer: Keypair.random().publicKey(),
  contractId: "CFAKEUSDC0000000000000000000000000000000000000000",
};

async function authHeader(walletAddress: string): Promise<Record<string, string>> {
  return { authorization: `Bearer ${await sessionJwt(walletAddress)}`, "content-type": "application/json" };
}

test("POST /me/provider/cash-out/:id/reconcile confirms a submitted transfer once", async () => {
  const result = openTestDatabase();
  try {
    const provider = Keypair.random().publicKey();
    await seedProviderProfile(result, { walletAddress: provider, isApproved: true });
    const treasury = Keypair.random().publicKey();
    const now = Math.floor(Date.now() / 1000);
    const built = await buildBalancePaymentTransaction(
      {
        sourceAddress: provider,
        destinationAddress: treasury,
        assetCode: FAKE_USDC.code,
        assetIssuer: FAKE_USDC.issuer,
        amount: "5000000",
      },
      { getAccount: async (publicKey) => new Account(publicKey, "0") },
    );
    const id = randomUUID();
    insertCashOutSync(result.db, {
      id,
      providerWalletAddress: provider,
      anchorTransactionId: `anchor-${id}`,
      treasuryAccount: treasury,
      memo: "1",
      memoType: "id",
      amount: "5000000",
      fiatAmount: "20",
      fiatCurrency: "TRY",
      anchorStatus: "pending",
      status: "awaiting_signature",
      paymentBuiltHash: built.txHash,
      paymentBuiltExpiresAt: now + 300,
      paymentSubmittedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const app = createTestApp(result.db, {
      reconcilePaymentDeps: {
        resolveUsdcAsset: async () => FAKE_USDC,
        getTransaction: async () =>
          ({
            status: rpc.Api.GetTransactionStatus.SUCCESS,
            envelopeXdr: built.unsignedXdr,
          }) as unknown as rpc.Api.GetTransactionResponse,
      },
    });
    const headers = await authHeader(provider);
    const response = await app.request(`/me/provider/cash-out/${id}/reconcile`, { method: "POST", headers });
    assert.equal(response.status, 200);
    const view = (await response.json()) as { status: string; statusLabel: string };
    assert.equal(view.status, "sent");
    assert.equal(view.statusLabel, "Sent");
  } finally {
    closeDatabase(result);
  }
});

test("the provider cash-out routes refuse a signed-in wallet with no provider profile", async () => {
  const result = openTestDatabase();
  try {
    const wallet = Keypair.random().publicKey();
    const app = createTestApp(result.db);
    const headers = await authHeader(wallet);
    for (const [method, path, body] of [
      ["GET", "/me/provider/cash-out/balance", undefined],
      ["GET", "/me/provider/cash-outs", undefined],
      ["POST", "/me/provider/cash-out", { amount: "5000000" }],
      ["POST", `/me/provider/cash-out/${randomUUID()}/submit`, { signedXdr: "AAAA" }],
      ["GET", `/me/provider/cash-out/${randomUUID()}`, undefined],
    ] as const) {
      const response = await app.request(path, {
        method,
        headers: { ...headers, "idempotency-key": randomUUID() },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(response.status, 404, `${method} ${path}`);
      const payload = (await response.json()) as { code: string };
      assert.equal(payload.code, "NOT_A_PROVIDER", `${method} ${path}`);
    }
  } finally {
    closeDatabase(result);
  }
});

test("POST /me/provider/cash-out/:id/submit does not ask for a passkey assertion header", async () => {
  const result = openTestDatabase();
  try {
    const provider = Keypair.random().publicKey();
    await seedProviderProfile(result, { walletAddress: provider, isApproved: true });
    const app = createTestApp(result.db);
    const response = await app.request(`/me/provider/cash-out/${randomUUID()}/submit`, {
      method: "POST",
      headers: { ...(await authHeader(provider)), "idempotency-key": randomUUID() },
      body: JSON.stringify({ signedXdr: "AAAA" }),
    });
    // No such cash-out: the request reaches the service instead of stopping at an assertion gate.
    assert.equal(response.status, 404);
  } finally {
    closeDatabase(result);
  }
});
