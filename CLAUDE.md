# CLAUDE.md — journal-mcp-server

Read `SPEC.md` first (what this is and what must stay true), then `README.md` (architecture, tools, auth, env vars).

## How to work with Riley
- Plan before coding. For anything bigger than a small fix, write a short plan and wait for a yes.
- If a change isn't in `SPEC.md`, say so and ask whether to update the spec first.
- Push back. If an idea is weak, risky or out of scope, say why. Don't just agree.
- Explain changes in plain language. Riley is a PM, not a full-time engineer.
- Show a task list for multi-step work.

## Working habits
- **Docs vs code:** when a doc (this file, `SPEC.md`, README) and the code disagree, follow the code, and list every mismatch you found in your final reply so the doc can be fixed.
- **Prove it works:** run the checks before saying something works, and paste the output. At the end of a task, say what you didn't test.
- **Never weaken tests:** don't weaken or delete an existing assertion or test to make a change pass. Fix the code, or stop and ask.
- **Read, then edit:** run the checks once before changing anything, so you know what was already failing. Then list the files you need, read them in one pass, make all the edits, and run the checks again.
- **No stray files:** don't create new markdown files without asking. Each fact lives in one file; update that file instead of starting another.
- **Say your assumptions:** before coding, state what you are assuming. If the request could mean two things, name both and ask instead of picking one quietly.
- **Surgical changes:** touch only the lines the task needs. Don't reformat or refactor nearby code. Mention unrelated dead code instead of deleting it, but remove anything your own change left unused.
- **One task, one session:** start a fresh session for each new task, or when a session gets long and slow, working from `PROGRESS.md` instead of a long chat history.
- **Fresh-eyes review:** before calling a change done, have a reviewer with fresh context check it: a subagent or a new session (a different model is better) that gets only the diff and the goal, never this conversation.
- **Hard checks over rules:** anything that must never break (the bearer-token check, OAuth) needs an automated test that fails when it breaks, not just a line in this file. If you find such a rule with no test, say so.

## Session handover
- At the start of a session, read `PROGRESS.md` (if it exists) to see where things stand.
- When a task finishes, or before moving to a fresh session, rewrite `PROGRESS.md` as current state only, 30 lines max: goal, done (with PR links), next step, anything broken or untested, files that matter now. Rewrite it; never append. Git history keeps the past. Create it on the first handover.
- Lasting decisions go one line each in `SPEC.md` ("X because Y"), so the next session doesn't undo them.
- This repo is public: no secrets, tokens or personal details in `PROGRESS.md`.

## Commands
| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server (port 3000) | `npm run dev` |
| Build / typecheck | `npm run build` |
| Tests | `npm test` |

## Layout
- `src/server.ts` Express app and routes
- `src/mcp.ts` tool definitions (Zod schemas, behaviour hints)
- `src/mcpAuth.ts` bearer-token check on `/mcp`
- `src/oauth.ts` OAuth metadata, consent page, code and token endpoints
- `src/journalStore.ts` `JournalStore` interface and the in-memory store
- `test/tools.test.ts` tool tests over the in-memory MCP transport

## Rules
- **Tests:** any change to a tool, auth or OAuth needs a test. Done means `npm run build` and `npm test` pass.
- **Secrets:** never commit `.env` or tokens. This repo is public.
- **No real data:** test fixtures use made-up entries only.
