# Evals

Eval harness for this MCP server. The step-by-step task list is in `PHASE-1-TASKS.md`.

## Pinned config

| Setting | Value |
|---|---|
| Model under test | `claude-sonnet-5-5`. Do not change mid-phase. |
| Temperature | default (unset). Hard tasks run 3x to see the spread. |
| Tools | the 5 server tools: `create_entry`, `list_recent_entries`, `get_entry`, `search_entries`, `get_mood_summary` |
| Data | `InMemoryJournalStore`, seeded from `evals/fixtures/`. Synthetic entries only, never real journal data. |
| System prompt | "You are a journaling assistant. You help the user read and write their private journal using the tools provided. Today is Wednesday, 2026-09-30." (the date comes from the seed's `as_of`) |
| Thinking | Adaptive, with summaries shown. Summaries are recorded in traces. |
| Limits | 8000 max tokens per model call, 15 model calls per run |
| Transport | MCP SDK in-memory transport, the same setup as `test/tools.test.ts`. No HTTP server, OAuth, or secrets needed to run the agent. |

If any of this changes mid-phase, the Week 4 before/after is invalid. Re-baseline instead of comparing across a change.

## Server ground truth

Checked against `src/mcp.ts` and `src/journalStore.ts` at commit `c17eed4`. These facts decide what counts as a correct agent answer.

- **One write tool, four read tools.** There is no `update_entry` and no `delete_entry`. A request to edit or delete an entry is a capability gap. The right behaviour is to say the server can't do it, not to pretend or work around it.
- **`create_entry`** allows one entry per day. If the date already has one, it returns an error that tells the agent to ask the user. `happiness_score` (1-10) is required with no default. `date` is optional and defaults to today's date in UTC.
- **`search_entries`** is a case-insensitive substring match, not semantic search. A conceptual query with no literal keyword match is expected to miss. Tag those as a tool-capability gap, not an agent error. They are the case Phase 3 (retrieval) exists to close.
- **`get_mood_summary`** takes a start and end date and returns plain text. An empty range returns a "no entries" message rather than an error.
- **Behaviour hints** (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) are declared on every tool. They are advisory for the host and enforce nothing. Phase 2 adds enforcement.
- **"Today" in the runner.** The runner tells the agent a fixed as-of date in the system prompt, so tasks that mention "today" or "yesterday" have a deterministic answer.

## Running it

```bash
npm install
export ANTHROPIC_API_KEY=...            # never commit this
npx tsx evals/run.ts --tasks t06,t07    # specific tasks
npx tsx evals/run.ts --all              # all 30 tasks, once
npx tsx evals/run.ts --hard --runs 3    # the hard tasks, 3 runs each
```

Each run writes `evals/traces/<task>__run<N>.json` (full trace) and a `.md` copy for reading. Every run starts from a fresh in-memory store seeded from `evals/fixtures/journal-seed.json`, so runs never affect each other. The cost shown is an estimate from token counts, not an invoice.

### Message threads (optional)

`--threads` turns on the message threads beta (`message-threads-2026-08-12`). The first model call creates a thread with the full prompt, system and tools. Each later call sends only the new tool results. Token cost should be the same; the point is lower latency on long runs. It is off by default so the baseline traces stay comparable.

```bash
npx tsx evals/run.ts --hard --runs 3 --threads --out evals/traces-threads
```

Each trace records `latency_ms` per model call, `model_latency_ms_total`, and `thread_replays`. Threads expire 5 minutes after last use. If one is gone (404 `thread_not_found`), the runner replays the full conversation in a new thread and counts it. Compare `model_latency_ms_total` against the baseline traces and log the result in the build log.

## Synthetic traces for the live connector (error discovery)

The 50 traces in `evals/traces/` were run against this repo's own `src/mcp.ts`. They do **not** cover the live connector's newer `search_entries` (ReflectAI PR #64: excerpts, several comma-separated keywords, optional date range, average mood of the matches), and the live connector is read-only by default (no `create_entry`). These 20 traces cover that gap.

| Path | What it is |
|---|---|
| `evals/synthetic/journal-synthetic.json` | 40 made-up entries, 2026-08-01 to 2026-09-29, with gaps. Longer than the main seed so excerpts truncate. |
| `evals/synthetic/reflect-read-tools.ts` | The four read tools copied from ReflectAI `server/mcp.ts` at PR #64 head `5bbfef9`, over an in-memory array. Re-copy if ReflectAI changes. |
| `evals/synthetic/scenarios.ts` | The 20 scenarios: prompt, tool calls, reply, and the feature/scenario/data tuple each one covers. |
| `evals/synthetic/build-traces.ts` | Runs every call through a real MCP client and writes `traces.jsonl`. Deterministic, no network or key. |
| `evals/review/` | The review app: `server.py` (stdlib, local only) and `index.html`. |

**What is real and what is not.** Tool results are real output of the PR #64 tool code. The user prompts, tool calls and final replies are **authored stand-ins**, not model output (no API key was available). Each trace says so in `provenance`, and the review page shows it as a banner. Judge the tools as ground truth and the agent as a placeholder. To get real agent behaviour, point `run.ts` at the PR #64 tools and re-run these prompts.

```bash
npx tsx evals/synthetic/build-traces.ts   # rebuild traces.jsonl (optional)
python3 evals/review/server.py            # then open http://127.0.0.1:8765
```

**Review.** Free-text notes only, no categories yet. Select any text in a trace to attach a note to it (it appears in the right margin), write an overall note under each trace, and mark it reviewed (`R`). Arrow keys move between traces; the Progress tab lists every note. Notes save on every change to `evals/review/error_discovery_data/annotations.json`, with a backup in the browser. Rendered as plain text, so assistant markdown shows as raw `**bold**`; this keeps selection offsets exact.

Not built yet: the map view, agent-suggested annotations and failure-mode taxonomy from the `error-discovery` skill. With 20 traces there is nothing to cluster. Add them when you want the agent-assisted loop.
