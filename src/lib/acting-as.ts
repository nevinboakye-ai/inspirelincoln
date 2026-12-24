import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Who a scheduled email is being sent as. Only the scheduled email sender
 * sets this (see src/lib/email/scheduled-run.ts), around one send at a time:
 * while it's set, the signed-in user and the database client are that
 * person's own, from a short session opened for them, instead of whoever's
 * cookies are on the request. Nothing a visitor sends can set it.
 */
export type ActingAs = { db: unknown; current: unknown };

export const actingAs = new AsyncLocalStorage<ActingAs>();
