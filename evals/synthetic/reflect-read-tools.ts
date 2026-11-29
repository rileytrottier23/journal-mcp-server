/**
 * The four READ tools of ReflectAI's live connector, as of ReflectAI PR #64
 * (head 5bbfef99fd50c688cc0225012c0e201517fe6312, "Connector search: excerpts,
 * multiple keywords, date range, mood average").
 *
 * Tool names, descriptions, schemas and output text are copied from
 * ReflectAI server/mcp.ts and server/journal-search.ts at that commit, so the
 * traces show what Claude would really see. Only the storage layer differs:
 * ReflectAI reads an encrypted database, this reads an in-memory array of
 * SYNTHETIC entries. Write tools are left out (the live connector is
 * read-only unless MCP_ALLOW_WRITES is on).
 *
 * If ReflectAI's tools change, re-copy from there; this file is not a design.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export interface Entry {
  date: string;
  content: string;
  happinessScore: number;
}

// ── server/journal-search.ts (verbatim logic) ───────────────────────────────

const EXCERPT_LENGTH = 200;

function parseSearchTerms(query: string): string[] {
  const terms = query
    .split(",")
    .map((t) => t.trim().toLocaleLowerCase())
    .filter((t) => t.length > 0);
  return Array.from(new Set(terms));
}

function firstMatchIndex(content: string, terms: string[]): number {
  const haystack = content.toLocaleLowerCase();
  let best = -1;
  for (const term of terms) {
    const i = haystack.indexOf(term);
    if (i !== -1 && (best === -1 || i < best)) best = i;
  }
  return best;
}

function matchesAnyTerm(content: string, terms: string[]): boolean {
  return firstMatchIndex(content, terms) !== -1;
}

function excerptAround(content: string, terms: string[], length = EXCERPT_LENGTH): string {
  const text = content.replace(/\s+/g, " ").trim();
  if (text.length <= length) return text;
  const match = Math.max(firstMatchIndex(text, terms), 0);
  let start = Math.max(0, match - Math.floor(length / 3));
  if (start + length > text.length) start = text.length - length;
  const end = start + length;
  return `${start > 0 ? "..." : ""}${text.slice(start, end).trim()}${end < text.length ? "..." : ""}`;
}

function averageHappiness(entries: { happinessScore: number }[]): number | null {
  if (entries.length === 0) return null;
  const total = entries.reduce((sum, e) => sum + e.happinessScore, 0);
  return Math.round((total / entries.length) * 10) / 10;
}

// ── storage stand-in (ReflectAI orders every read newest first) ─────────────

function makeStorage(entries: Entry[]) {
  const all = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const inRange = (start: string, end: string) => all.filter((e) => e.date >= start && e.date <= end);
  return {
    getUserJournalEntries: async () => all,
    getJournalEntry: async (date: string) => all.find((e) => e.date === date),
    getJournalEntriesInRange: async (start: string, end: string) => inRange(start, end),
    // Same shape as DatabaseStorage.searchJournalEntries in PR #64.
    searchJournalEntries: async (terms: string[], limit: number, startDate?: string, endDate?: string) => {
      const pool = startDate || endDate ? inRange(startDate ?? "0000-01-01", endDate ?? "9999-12-31") : all;
      return pool.filter((e) => matchesAnyTerm(e.content, terms)).slice(0, limit);
    },
  };
}

// ── server/mcp.ts registerReadTools (PR #64) ────────────────────────────────

export function createReflectReadServer(entries: Entry[]): McpServer {
  const storage = makeStorage(entries);
  const server = new McpServer({ name: "reflect-journal", version: "1.0.0" });
  const text = (t: string, isError = false) => ({
    ...(isError ? { isError: true } : {}),
    content: [{ type: "text" as const, text: t }],
  });

  server.tool(
    "list_recent_entries",
    "List the most recent journal entries, newest first.",
    {
      count: z.number().int().min(1).max(50).default(5).describe("Number of entries to return (default 5, max 50)"),
    },
    { title: "List recent entries", readOnlyHint: true, openWorldHint: false },
    async ({ count }) => {
      const list = (await storage.getUserJournalEntries()).slice(0, count);
      if (list.length === 0) return text("No journal entries found.");
      return text(list.map((e) => `[${e.date}] Happiness: ${e.happinessScore}/10\n${e.content}`).join("\n\n---\n\n"));
    },
  );

  server.tool(
    "get_entry",
    "Fetch a single journal entry by date.",
    {
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .describe("Date in YYYY-MM-DD format, e.g. 2026-08-13"),
    },
    { title: "Get journal entry", readOnlyHint: true, openWorldHint: false },
    async ({ date }) => {
      const entry = await storage.getJournalEntry(date);
      if (!entry) return text(`No journal entry found for ${date}.`, true);
      return text(`[${entry.date}] Happiness: ${entry.happinessScore}/10\n\n${entry.content}`);
    },
  );

  server.tool(
    "search_entries",
    "Search journal entries by keyword (case-insensitive). Pass several comma-separated keywords to match any of them, and include similar words yourself (e.g. \"exercise, workout, gym, run\"). Optionally limit to a date range. Returns newest first: each match's date, happiness score and a short excerpt around the match, plus the average happiness of the matches. Use get_entry for an entry's full text.",
    {
      query: z.string().min(1).describe("Keyword or phrase, or several separated by commas (matches any)"),
      start_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .describe("Only entries on or after this date (YYYY-MM-DD)"),
      end_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .describe("Only entries on or before this date (YYYY-MM-DD)"),
      limit: z.number().int().min(1).max(50).default(10).describe("Maximum number of results to return (default 10)"),
    },
    { title: "Search journal entries", readOnlyHint: true, openWorldHint: false },
    async ({ query, start_date, end_date, limit }) => {
      const terms = parseSearchTerms(query);
      if (terms.length === 0) return text("Give at least one keyword to search for.");
      const results = await storage.searchJournalEntries(terms, limit, start_date, end_date);
      if (results.length === 0) return text(`No entries found matching "${query}".`);
      const body = results
        .map((e) => `[${e.date}] Happiness: ${e.happinessScore}/10\n${excerptAround(e.content, terms)}`)
        .join("\n\n---\n\n");
      return text(
        `Found ${results.length} entr${results.length === 1 ? "y" : "ies"} matching "${query}" (average happiness ${averageHappiness(results)}/10). Excerpts only; use get_entry for full text.\n\n${body}`,
      );
    },
  );

  server.tool(
    "get_mood_summary",
    "Summarise happiness scores across a date range. Returns average, min, max, entry count, and a breakdown by score tier. Useful for spotting mood trends.",
    {
      start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Start date (YYYY-MM-DD, inclusive)"),
      end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("End date (YYYY-MM-DD, inclusive)"),
    },
    { title: "Mood summary", readOnlyHint: true, openWorldHint: false },
    async ({ start_date, end_date }) => {
      const list = await storage.getJournalEntriesInRange(start_date, end_date);
      if (list.length === 0) return text(`No entries found between ${start_date} and ${end_date}.`);
      const scores = list.map((e) => e.happinessScore);
      const avg = (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1);
      const min = Math.min(...scores);
      const max = Math.max(...scores);
      const buckets = { "1–3 (low)": 0, "4–6 (mid)": 0, "7–10 (high)": 0 };
      for (const s of scores) {
        if (s <= 3) buckets["1–3 (low)"]++;
        else if (s <= 6) buckets["4–6 (mid)"]++;
        else buckets["7–10 (high)"]++;
      }
      const breakdown = Object.entries(buckets)
        .map(([label, count]) => `  ${label}: ${count} day${count !== 1 ? "s" : ""}`)
        .join("\n");
      return text(
        [
          `Mood summary: ${start_date} → ${end_date}`,
          `Days with entries: ${list.length}`,
          `Average happiness: ${avg}/10`,
          `Range: ${min}–${max}/10`,
          `Breakdown:`,
          breakdown,
        ].join("\n"),
      );
    },
  );

  return server;
}
