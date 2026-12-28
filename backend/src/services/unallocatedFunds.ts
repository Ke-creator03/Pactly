import type { Db } from "../db/client.js";
import { listOpenHoldsForClient } from "../db/bookings.js";
import { sumPendingWithdrawalReservations } from "../db/fundLedger.js";
import { resolveUsdcAsset, type ResolveUsdcAssetOptions, type UsdcAsset } from "../anchor/usdc.js";
import { Horizon } from "@stellar/stellar-sdk";
import { config } from "../config.js";
import { systemClock } from "../clock.js";

export interface UnallocatedFundsView {
  balance: string;
  unallocated: string;
  unallocatedBalance: string;
  asset: string;
  hasTrustline: boolean;
  belowWithdrawalMinimum: boolean;
  withdrawalMinimum?: string;
}

export interface UnallocatedFundsDeps extends ResolveUsdcAssetOptions {
  /** Injectable resolver seam (mirrors `services/booking.ts`); defaults to
   * the module-level `resolveUsdcAsset`. */
  resolveUsdcAsset?: (options?: ResolveUsdcAssetOptions) => Promise<UsdcAsset>;
  readBalance?: (account: string, assetCode: string, assetIssuer: string) =>
    Promise<{ balance: string; hasTrustline: boolean }>;
  withdrawalMinimum?: string;
  now?: number;
}

export function integerUnits(value: string): bigint | undefined {
  return /^\d+$/.test(value) ? BigInt(value) : undefined;
}

async function defaultReadBalance(account: string, assetCode: string, assetIssuer: string) {
  const horizonUrl = config.stellarNetworkPassphrase.startsWith("Public Global Stellar Network")
    ? "https://horizon.stellar.org"
    : "https://horizon-testnet.stellar.org";
  try {
    const loaded = await new Horizon.Server(horizonUrl).loadAccount(account);
    const line = loaded.balances.find((b) => "asset_code" in b && b.asset_code === assetCode && b.asset_issuer === assetIssuer);
    if (!line || !("balance" in line)) return { balance: "0", hasTrustline: false };
    const [whole = "0", fraction = ""] = String(line.balance).split(".");
    const smallest = `${whole}${fraction.padEnd(7, "0").slice(0, 7)}`.replace(/^0+(?=\d)/, "");
    return { balance: smallest || "0", hasTrustline: true };
  } catch {
    return { balance: "0", hasTrustline: false };
  }
}

export async function getUnallocatedFunds(
  db: Db,
  walletAddress: string,
  deps: UnallocatedFundsDeps = {},
): Promise<UnallocatedFundsView> {
  const resolveUsdc =
    deps.resolveUsdcAsset ??
    ((options?: ResolveUsdcAssetOptions) => resolveUsdcAsset({ fetchImpl: options?.fetchImpl ?? deps.fetchImpl, forceRefresh: options?.forceRefresh, store: options?.store }));
  const usdc = await resolveUsdc();
  const read = deps.readBalance ?? defaultReadBalance;
  const account = await read(walletAddress, usdc.code, usdc.issuer);
  const balance = integerUnits(account.balance) ?? 0n;
  const now = deps.now ?? systemClock.nowSeconds();

  const openHolds = await listOpenHoldsForClient(db, walletAddress, now);
  // A hold whose anchor transfer has not completed yet means the client's
  // custodial balance cannot be safely attributed: pending deposits share
  // one account, so nothing is withdrawable until they resolve. A hold
  // whose transfer *has* completed leaves its USDC unallocated (still
  // available to reuse or return) until it is actually funded into escrow.
  const hasPendingAnchorDeposit = openHolds.some(
    (hold) => hold.anchorDepositStatus !== "completed",
  );
  const committed = hasPendingAnchorDeposit ? balance : 0n;
  const reservedForReturns = await sumPendingWithdrawalReservations(db, walletAddress);
  const unallocated = balance > committed + reservedForReturns ? balance - committed - reservedForReturns : 0n;
  const minimum = deps.withdrawalMinimum ? integerUnits(deps.withdrawalMinimum) : undefined;

  return {
    balance: balance.toString(),
    unallocated: unallocated.toString(),
    unallocatedBalance: unallocated.toString(),
    asset: usdc.code,
    hasTrustline: account.hasTrustline,
    belowWithdrawalMinimum: minimum !== undefined && unallocated < minimum,
    withdrawalMinimum: deps.withdrawalMinimum,
  };
}
