# Persisted Timestamp Columns and Units

Every persisted timestamp column in `backend/src/db/schema.ts` stores a UTC integer timestamp in either **epoch seconds** (`clock.nowSeconds()`) or **epoch milliseconds** (`clock.nowMs()`).

> **Rule for new columns:** Every new timestamp column must be added to `PERSISTED_TIMESTAMP_COLUMNS` in `backend/src/db/schema.ts` and documented here with its exact unit. Prefer **epoch seconds** for domain timestamps (bookings, availability, cash-outs, reviews, events) and **epoch milliseconds** only when sub-second ordering or millisecond TTLs are required (audit logs, job leases, auth challenges, caches). **Never mix units within a column or compare a seconds column against a milliseconds value.**

Existing stored rows are intentionally unchanged; this inventory records the exact unit already written and read by the backend.

## Complete Column Inventory

| Table | SQL Column | Drizzle Property | Unit | Purpose / Notes |
|---|---|---|---|---|
| `idempotency_responses` | `expires_at` | `expiresAt` | **epoch seconds** | Idempotency response retention expiry (`nowSeconds + retentionSeconds`) |
| `provider_applications` | `decision_at` | `decisionAt` | **epoch ms** | When an admin approved or rejected the application |
| `provider_applications` | `created_at` | `createdAt` | **epoch ms** | When the application row was created |
| `provider_profiles` | `suspended_at` | `suspendedAt` | **epoch ms** | When an admin suspended the shop (`null` when active) |
| `provider_profiles` | `notice_end_date` | `noticeEndDate` | **epoch seconds** | End of the shop's public notice window (`null` when unset) |
| `provider_profiles` | `created_at` | `createdAt` | **epoch ms** | When the provider profile row was created |
| `availability_slots` | `starts_at` | `startsAt` | **epoch seconds** | Concrete slot start instant |
| `availability_slots` | `withdrawn_at` | `withdrawnAt` | **epoch seconds** | Soft-withdrawal instant when referenced by an inactive booking |
| `availability_slots` | `created_at` | `createdAt` | **epoch ms** | When the slot row was created |
| `provider_closed_dates` | `created_at` | `createdAt` | **epoch ms** | When the date closure was recorded |
| `bookings` | `cancel_deadline` | `cancelDeadline` | **epoch seconds** | End of free cancellation window (`slotStartsAt - cancellationWindowHours * 3600`) |
| `bookings` | `escrow_reconciled_at` | `escrowReconciledAt` | **epoch seconds** | Last successful chain reconciliation for this booking |
| `bookings` | `escrow_reconcile_attempted_at` | `escrowReconcileAttemptedAt` | **epoch seconds** | Last user-requested reconcile attempt (cooldown guard) |
| `bookings` | `escrow_lock_claimed_at` | `escrowLockClaimedAt` | **epoch seconds** | In-flight deploy claim timestamp |
| `bookings` | `hold_expires_at` | `holdExpiresAt` | **epoch seconds** | Slot hold expiry (`nowSeconds + 600`; expired when `<= now`) |
| `bookings` | `hold_released_at` | `holdReleasedAt` | **epoch seconds** | Early release instant (e.g. shop closed date) |
| `bookings` | `deploy_submitted_at` | `deploySubmittedAt` | **epoch seconds** | When the signed deploy transaction was relayed |
| `bookings` | `escrow_complete_submitted_at` | `escrowCompleteSubmittedAt` | **epoch seconds** | When the signed complete transaction was relayed |
| `bookings` | `escrow_approve_submitted_at` | `escrowApproveSubmittedAt` | **epoch seconds** | When the signed approve transaction was relayed |
| `bookings` | `escrow_release_submitted_at` | `escrowReleaseSubmittedAt` | **epoch seconds** | When the signed release transaction was relayed |
| `bookings` | `escrow_dispute_submitted_at` | `escrowDisputeSubmittedAt` | **epoch seconds** | When the signed dispute transaction was relayed |
| `bookings` | `escrow_resolve_submitted_at` | `escrowResolveSubmittedAt` | **epoch seconds** | When the signed resolve transaction was relayed |
| `bookings` | `in_person_balance_corrected_at` | `inPersonBalanceCorrectedAt` | **epoch seconds** | When the shop corrected a recorded in-person balance |
| `bookings` | `anchor_deposit_expires_at` | `anchorDepositExpiresAt` | **epoch seconds** | Anchor-reported SEP-6 deposit expiry |
| `bookings` | `anchor_deposit_updated_at` | `anchorDepositUpdatedAt` | **epoch seconds** | Last successful SEP-6 deposit open/poll |
| `bookings` | `verified_session_counted_at` | `verifiedSessionCountedAt` | **epoch seconds** | Once-only marker when the release incremented `verified_session_count` |
| `bookings` | `provider_cancellation_counted_at` | `providerCancellationCountedAt` | **epoch seconds** | Once-only marker when `provider-cancel` incremented `provider_cancellation_count` |
| `bookings` | `arrived_at` | `arrivedAt` | **epoch seconds** | When the shop marked the client as arrived |
| `bookings` | `declined_at` | `declinedAt` | **epoch seconds** | When the shop declined the unpaid hold |
| `bookings` | `client_reminder_shown_at` | `clientReminderShownAt` | **epoch seconds** | Once-only marker when the client reminder was shown |
| `bookings` | `provider_reminder_shown_at` | `providerReminderShownAt` | **epoch seconds** | Once-only marker when the provider reminder was shown |
| `bookings` | `created_at` | `createdAt` | **epoch ms** | When the booking row was created |
| `reviews` | `created_at` | `createdAt` | **epoch seconds** | When the review was submitted |
| `cash_outs` | `created_at` | `createdAt` | **epoch seconds** | When the SEP-6 cash-out was initiated |
| `cash_outs` | `updated_at` | `updatedAt` | **epoch seconds** | Last update/poll of the cash-out |
| `cash_outs` | `sent_at` | `sentAt` | **epoch seconds** | When the cash-out USDC payment was confirmed on chain |
| `anchor_status_transitions` | `created_at` | `createdAt` | **epoch seconds** | When the anchor status transition was recorded |
| `used_challenge_nonces` | `expires_at` | `expiresAt` | **epoch ms** | SEP-10 challenge timebound maxTime (`maxTime * 1000`) |
| `used_challenge_nonces` | `used_at` | `usedAt` | **epoch ms** | When the challenge nonce was redeemed |
| `pactly_sessions` | `created_at` | `createdAt` | **epoch ms** | When the Pactly session was created |
| `pactly_sessions` | `last_seen_at` | `lastSeenAt` | **epoch ms** | Last authenticated request or token renewal on this session |
| `pactly_sessions` | `revoked_at` | `revokedAt` | **epoch ms** | When the session was revoked (`null` while active) |
| `anchor_jwts` | `expires_at` | `expiresAt` | **epoch ms** | Decoded anchor JWT `exp` claim (`exp * 1000`) |
| `anchor_jwts` | `updated_at` | `updatedAt` | **epoch ms** | When the cached anchor JWT was stored |
| `event_worker_state` | `updated_at` | `updatedAt` | **epoch ms** | Last time the legacy chain event cursor advanced |
| `reindex_progress` | `updated_at` | `updatedAt` | **epoch ms** | Last time the escrow re-index checkpoint was written |
| `processed_events` | `processed_at` | `processedAt` | **epoch ms** | When the chain event was applied |
| `escrow_processed_events` | `processed_at` | `processedAt` | **epoch ms** | When the reconciled escrow lifecycle action was applied |
| `escrow_reconciler_watermarks` | `updated_at` | `updatedAt` | **epoch ms** | Last time the per-contract watermark was updated |
| `escrow_dispute_resolutions` | `decided_at` | `decidedAt` | **epoch seconds** | When the admin built the resolve-dispute transaction |
| `users` | `created_at` | `createdAt` | **epoch ms** | When the passkey user row was created |
| `passkey_credentials` | `created_at` | `createdAt` | **epoch ms** | When the WebAuthn credential was registered |
| `passkey_credentials` | `failures_reset_at` | `failuresResetAt` | **epoch ms** | When the passkey failure counter was last updated/reset |
| `provider_breaks` | `created_at` | `createdAt` | **epoch ms** | When the recurring weekly break row was created |
| `webauthn_challenges` | `expires_at` | `expiresAt` | **epoch ms** | Pending WebAuthn ceremony expiry (`nowMs + 5m`) |
| `admin_decision_audit` | `decided_at` | `decidedAt` | **epoch ms** | When the admin decision was recorded |
| `audit_log` | `created_at` | `createdAt` | **epoch ms** | Hash-chained audit log entry timestamp |
| `escrow_dispute_openings` | `opened_at` | `openedAt` | **epoch seconds** | When the dispute was opened |
| `escrow_dispute_openings` | `withdrawn_at` | `withdrawnAt` | **epoch seconds** | When the opener withdrew the dispute |
| `saved_shops` | `created_at` | `createdAt` | **epoch seconds** | When the client saved the shop |
| `shop_reports` | `created_at` | `createdAt` | **epoch seconds** | When the client reported the shop |
| `waitlist_entries` | `created_at` | `createdAt` | **epoch seconds** | When the client joined the waitlist |
| `escrow_contract_deployments` | `deployed_at` | `deployedAt` | **epoch seconds** | When the deployed escrow contract id was recorded |
| `escrow_events` | `created_at` | `createdAt` | **epoch seconds** | When the party-facing escrow event was recorded |
| `jobs` | `lease_expires_at` | `leaseExpiresAt` | **epoch ms** | Active job lease expiry |
| `jobs` | `next_run_at` | `nextRunAt` | **epoch ms** | Earliest instant any instance may run the job next |
| `jobs` | `last_started_at` | `lastStartedAt` | **epoch ms** | Last job run start |
| `jobs` | `last_finished_at` | `lastFinishedAt` | **epoch ms** | Last job run finish |
| `jobs` | `last_succeeded_at` | `lastSucceededAt` | **epoch ms** | Last successful job run finish |
| `jobs` | `last_error_at` | `lastErrorAt` | **epoch ms** | Last failed job run finish |
| `trustless_work_circuit` | `opened_at_ms` | `openedAtMs` | **epoch ms** | When the Trustless Work circuit breaker opened (`null` when closed) |
| `trustless_work_circuit` | `last_reconcile_at_ms` | `lastReconcileAtMs` | **epoch ms** | Last successful serverless reconciler run timestamp |
| `custodial_signature_audit` | `signed_at` | `signedAt` | **epoch seconds** | When the server signed a custodial transaction |
| `wallet_login_failures` | `blocked_until` | `blockedUntil` | **epoch ms** | Rate-limit unblock instant for failed wallet logins |
| `wallet_login_failures` | `expires_at` | `expiresAt` | **epoch ms** | Failure-bucket reset/cleanup expiry |

## Expiry Boundary Rule

- **Standard expiries (`isExpired`: `now >= expiresAt`):** an expiring value equal to `now` is **expired**, and valid only while `now < expiresAt` (`isStillValid`). Applies to `webauthn_challenges.expires_at`, `anchor_jwts.expires_at`, `idempotency_responses.expires_at`, SEP-38 quote expiry, rate-limit windows, `jobs.lease_expires_at`, wallet signer expiries, and `rescheduleLockedBooking`'s `cancel_deadline` check.
- **Inclusive deadlines (`isPastDeadline`: `now > deadline`):** a deadline equal to `now` is still **valid**, and expires strictly after (`now > deadline`). Applies to `bookings.hold_expires_at` (`requireHoldNotExpired` / `insertBookingHoldIfSlotFree`) and `bookings.cancel_deadline` in `services/booking.ts`'s `suggestedOutcome` for `client-cancel`.
