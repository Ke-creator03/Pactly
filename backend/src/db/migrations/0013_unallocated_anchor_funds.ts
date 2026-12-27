/**
 * Issue #255: unallocated anchor funds.
 *
 * A completed anchor transfer can outlive the hold it funded, so the booking
 * records whether the transfer completed (`hold_transfer_completed`), and a
 * `fund_ledger` table records withdrawal reservations/completions so
 * already-committed USDC is not offered for reuse.
 */

import type { Database } from "better-sqlite3";

import type { Migration } from "./index.js";
import { hasColumn } from "./baseline.js";

/** Issue #255: indexes the fund_ledger table adds on top of the baseline. */
export const UNALLOCATED_FUNDS_INDEXES: ReadonlyArray<{ name: string; sql: string }> = [
  { name: "idx_fund_ledger_wallet", sql: "ON fund_ledger(wallet_address, created_at)" },
];

/** Also run on every open, like the baseline's own index self-heal. */
export function ensureUnallocatedFundsIndexes(sqlite: Database): void {
  for (const index of UNALLOCATED_FUNDS_INDEXES) {
    sqlite.exec(`CREATE INDEX IF NOT EXISTS ${index.name} ${index.sql}`);
  }
}

export const migration: Migration = {
  version: 13,
  up(sqlite: Database): void {
    if (!hasColumn(sqlite, "bookings", "hold_transfer_completed")) {
      sqlite.exec(`ALTER TABLE bookings ADD COLUMN hold_transfer_completed INTEGER NOT NULL DEFAULT 0`);
    }
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS fund_ledger (
        id TEXT PRIMARY KEY,
        wallet_address TEXT NOT NULL,
        kind TEXT NOT NULL,
        amount TEXT NOT NULL,
        booking_id TEXT,
        withdrawal_id TEXT,
        created_at INTEGER NOT NULL
      );
    `);
    ensureUnallocatedFundsIndexes(sqlite);
  },
};
