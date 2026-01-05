import { z } from "zod";

export function jsonOk(data: any, init?: number) {
  return new Response(JSON.stringify(data), {
    status: init ?? 200,
    headers: { "content-type": "application/json" }
  });
}

export function jsonErr(message: string, status = 400) {
  return jsonOk({ success: false, message }, status);
}

// Status values supported by the API.  These mirror the Status type in lib/types.ts
export const statusEnum = z.enum([
  "Backlog",
  "Todo",
  "In Progress",
  "Blocked",
  "In Review",
  "Done",
  "Cancelled",
]);
