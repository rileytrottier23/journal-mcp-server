/**
 * Builds evals/synthetic/traces.jsonl.
 *
 *   npx tsx evals/synthetic/build-traces.ts          # write traces.jsonl
 *   npx tsx evals/synthetic/build-traces.ts --dump   # also print every tool result
 *
 * Every tool call in scenarios.ts is sent through a real MCP client over the
 * SDK's in-memory transport to the PR #64 tool code, against the synthetic
 * journal. No network, no API key, no real data. Output is deterministic.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createReflectReadServer, type Entry } from "./reflect-read-tools.js";
import { AS_OF, scenarios } from "./scenarios.js";

const here = dirname(fileURLToPath(import.meta.url));
const dump = process.argv.includes("--dump");

const journal = JSON.parse(readFileSync(join(here, "journal-synthetic.json"), "utf8")) as {
  entries: { date: string; content: string; happiness_score: number }[];
};
const entries: Entry[] = journal.entries.map((e) => ({
  date: e.date,
  content: e.content,
  happinessScore: e.happiness_score,
}));

const SYSTEM = `You are a journaling assistant. You help the user read their private journal using the tools provided. Today is Wednesday, ${AS_OF}.`;

async function main() {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createReflectReadServer(entries);
  const client = new Client({ name: "synthetic-trace-builder", version: "0.0.0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  const { tools } = await client.listTools();
  const lines: string[] = [];

  for (const sc of scenarios) {
    const turns: Record<string, unknown>[] = [{ role: "user", text: sc.prompt }];
    let n = 0;
    for (const step of sc.steps) {
      n++;
      const id = `syn_${sc.id}_${n}`;
      if (step.say) turns.push({ role: "assistant", text: step.say });
      turns.push({ role: "tool_call", id, name: step.call.name, arguments: step.call.args });
      const res = await client.callTool({ name: step.call.name, arguments: step.call.args });
      const content = res.content as { type: string; text: string }[];
      const text = content.map((c) => c.text).join("\n");
      turns.push({ role: "tool_result", id, name: step.call.name, is_error: res.isError === true, text });
      if (dump) console.log(`\n## ${sc.id} call ${n}: ${step.call.name} ${JSON.stringify(step.call.args)}\n${res.isError ? "[isError] " : ""}${text}`);
    }
    turns.push({ role: "assistant", text: sc.reply, final: true });

    lines.push(
      JSON.stringify({
        id: sc.id,
        trace_version: 1,
        provenance: {
          agent_turns: "authored (not model-generated)",
          tool_results: "real output of the PR #64 tool code over the synthetic journal",
          reflectai_pr: "ReflectAI#64",
          reflectai_pr_head: "5bbfef99fd50c688cc0225012c0e201517fe6312",
        },
        tuple: sc.tuple,
        as_of: AS_OF,
        system: SYSTEM,
        turns,
        num_tool_calls: sc.steps.length,
      }),
    );
  }

  writeFileSync(join(here, "traces.jsonl"), lines.join("\n") + "\n");
  console.log(`tools served: ${tools.map((t) => t.name).join(", ")}`);
  console.log(`wrote ${lines.length} traces to evals/synthetic/traces.jsonl`);
  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
