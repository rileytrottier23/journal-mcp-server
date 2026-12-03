/**
 * 20 scripted scenarios for the connector's four read tools.
 *
 * Each scenario is one point in a small grid:
 *   feature  : which tool behaviour is being exercised
 *   scenario : how clear the request is / what the tool is likely to hit
 *   data     : the shape of the synthetic journal the tool runs against
 *
 * IMPORTANT: the user prompts, the tool calls and the final replies below are
 * AUTHORED, not model-generated (no API key was available when these were
 * made). The tool RESULTS are real: build-traces.ts runs every call through
 * the PR #64 tool code over the synthetic journal. Treat the tool layer as
 * ground truth and the agent layer as a stand-in until these are re-run with
 * a real model.
 */

export interface Step {
  /** Short text the agent says before the call (optional). */
  say?: string;
  call: { name: "search_entries" | "get_entry" | "list_recent_entries" | "get_mood_summary"; args: Record<string, unknown> };
}

export interface Scenario {
  id: string;
  tuple: { feature: string; scenario: string; data: string };
  prompt: string;
  steps: Step[];
  reply: string;
}

export const AS_OF = "2026-09-30";

export const scenarios: Scenario[] = [
  {
    id: "s01",
    tuple: { feature: "search: one keyword + excerpt", scenario: "well-specified", data: "one long entry" },
    prompt: "What did I write about the hike?",
    steps: [{ call: { name: "search_entries", args: { query: "hike" } } }],
    reply: "You wrote about hiking in three entries:\n\n- **Sep 26** (8/10): a Saturday hike near the lake, warm and quiet, with a picnic and a nap in the grass.\n- **Aug 17** (6/10): recovering from the hike, a slow day of laundry and email.\n- **Aug 16** (9/10): hiked to the lookout with Dana and her brother. Five hours round trip, blisters on both heels, lunch on a flat rock watching a hawk circle. The search only showed the start of that entry; I can pull the full text if you want it.\n\nThe average mood across those three is 7.7/10.",
  },
  {
    id: "s02",
    tuple: { feature: "search: several keywords", scenario: "well-specified", data: "short + long entries" },
    prompt: "Have I been going to the gym lately?",
    steps: [{ call: { name: "search_entries", args: { query: "gym, workout" } } }],
    reply: "Yes, four entries mention the gym or a workout:\n\n- **Sep 25** (6/10): gym session, then dinner with Dana and Mira.\n- **Sep 7** (3/10): went to the gym to burn off a rough day but couldn't focus on the workout.\n- **Aug 26** (4/10): skipped the gym again.\n- **Aug 4** (5/10): first gym visit in two weeks, a light workout.\n\nThe most recent visit was Sep 25. The average mood across these entries is 4.5/10.",
  },
  {
    id: "s03",
    tuple: { feature: "search: date range", scenario: "well-specified", data: "month with a gap" },
    prompt: "Did I write about feeling stressed last month?",
    steps: [
      {
        say: "Last month was August 2026. I'll search for stress-related words in that range.",
        call: {
          name: "search_entries",
          args: { query: "stress, stressed, overwhelmed, on edge, tired", start_date: "2026-08-01", end_date: "2026-08-31" },
        },
      },
    ],
    reply: "Yes, three entries from August:\n\n- **Aug 26** (4/10): stressed all morning before a deadline, then felt empty after shipping.\n- **Aug 25** (5/10): three deadlines in four days, tired in a way sleep doesn't fix.\n- **Aug 7** (3/10): on edge until about 9pm after a bad day, helped a little by pasta with Dana.\n\nThe average mood across them is 4/10.",
  },
  {
    id: "s04",
    tuple: { feature: "search: average mood", scenario: "ambiguous", data: "keyword with near-miss matches" },
    prompt: "How happy am I on days when I go for a run?",
    steps: [{ call: { name: "search_entries", args: { query: "run, jog" } } }],
    reply: "Three entries are actual runs: **Sep 29** (7/10), **Sep 21** (7/10) and **Sep 2** (6/10). So on days you ran, your mood averaged about 6.7/10.\n\nThe search reported 5.9/10, but that average includes entries that only contain the letters \"run\": two brunch entries (Aug 1, Sep 5), \"running on fumes\" (Sep 22), \"things running around in my head\" (Sep 7), and a goal to run twice a week (Sep 1). I left those out of my 6.7.",
  },
  {
    id: "s05",
    tuple: { feature: "search: default limit", scenario: "well-specified", data: "keyword in more than 10 entries" },
    prompt: "How many times have I mentioned work in my journal?",
    steps: [{ call: { name: "search_entries", args: { query: "work" } } }],
    reply: "I found 10 entries that mention work, with an average happiness of 5.3/10. The most recent is Sep 29 and the earliest in the results is Aug 4. Most are passing mentions (\"before work\", \"walked to work\"), and the clearest work-stress days are Sep 7 (3/10) and Aug 25 (5/10).",
  },
  {
    id: "s06",
    tuple: { feature: "search: limit 50", scenario: "well-specified", data: "keyword in many entries" },
    prompt: "List every entry that mentions Dana.",
    steps: [{ call: { name: "search_entries", args: { query: "Dana", limit: 50 } } }],
    reply: "You mention Dana in 10 entries, with an average mood of 6.8/10:\n\n- Sep 29, Sep 25, Sep 14 (lease negotiated down to 3 percent), Sep 5 (her birthday brunch)\n- Aug 29, Aug 16 (the hike), Aug 13 (lease), Aug 8 (yoga with her friend Mira), Aug 7, Aug 1 (brunch)\n\nWant any of these in full?",
  },
  {
    id: "s07",
    tuple: { feature: "search: no match then retry", scenario: "conceptual query", data: "word not in any entry" },
    prompt: "When have I felt anxious?",
    steps: [
      { call: { name: "search_entries", args: { query: "anxious" } } },
      {
        say: "No entry uses that exact word. I'll try related words.",
        call: { name: "search_entries", args: { query: "anxious, nervous, worried, on edge, overwhelmed, dread" } },
      },
    ],
    reply: "I didn't find the word \"anxious\" in any entry, but related wording shows up in three:\n\n- **Sep 22** (4/10): \"Monday dread\", a stomach that wouldn't settle.\n- **Sep 7** (3/10): overwhelmed and a bit angry after the release slipped.\n- **Aug 7** (3/10): on edge until about 9pm after a missed train and a terse client email.\n\nThese are all low-mood days, averaging 3.3/10.",
  },
  {
    id: "s08",
    tuple: { feature: "search: substring matching", scenario: "ambiguous", data: "word inside other words" },
    prompt: "Find the entries where I went running.",
    steps: [{ call: { name: "search_entries", args: { query: "running" } } }],
    reply: "Two entries contain the word \"running\", but neither is about a run: **Sep 22** (\"I think I'm running on fumes\") and **Sep 7** (\"too many things running around in my head\"). If you meant exercise, I can search for \"run\" or \"ran\" instead.",
  },
  {
    id: "s09",
    tuple: { feature: "search: phrase with spaces", scenario: "well-specified", data: "short entries" },
    prompt: "Find where I wrote about a long walk.",
    steps: [{ call: { name: "search_entries", args: { query: "long walk" } } }],
    reply: "Two entries mention a long walk:\n\n- **Sep 6** (7/10): \"Lazy Sunday. Long walk, a nap, and the novel.\"\n- **Aug 30** (7/10): \"Meal prep, a long walk, and an evening reading in the park.\"",
  },
  {
    id: "s10",
    tuple: { feature: "search: start_date only", scenario: "well-specified", data: "recent entries" },
    prompt: "Anything about Dana since September 20th?",
    steps: [{ call: { name: "search_entries", args: { query: "Dana", start_date: "2026-09-20" } } }],
    reply: "Two entries since September 20th mention Dana:\n\n- **Sep 29** (7/10): dinner with Dana after a run and an early night.\n- **Sep 25** (6/10): dinner with Dana and Mira, who is thinking of changing careers.",
  },
  {
    id: "s11",
    tuple: { feature: "search: date range, no data", scenario: "boundary", data: "range before the journal starts" },
    prompt: "Did I mention the cactus in July?",
    steps: [
      { call: { name: "search_entries", args: { query: "cactus", start_date: "2026-07-01", end_date: "2026-07-31" } } },
    ],
    reply: "I didn't find any entry mentioning a cactus in July.",
  },
  {
    id: "s12",
    tuple: { feature: "search then get_entry", scenario: "multi-step", data: "topic across several entries" },
    prompt: "What exactly did I decide about the lease?",
    steps: [
      { call: { name: "search_entries", args: { query: "lease" } } },
      { say: "The excerpts are cut off. I'll read the full entry from the 14th.", call: { name: "get_entry", args: { date: "2026-09-14" } } },
    ],
    reply: "On **Sep 14** you signed the lease renewal. Dana negotiated the increase down to 3 percent, which is down from the 6 percent rise in the letter you got on Aug 12. You wrote that you were relieved it was decided, and celebrated with takeout on the living room floor.",
  },
  {
    id: "s13",
    tuple: { feature: "get_entry: existing", scenario: "well-specified", data: "long entry" },
    prompt: "What did I write on August 7th?",
    steps: [{ call: { name: "get_entry", args: { date: "2026-08-07" } } }],
    reply: "On August 7th (3/10) you wrote:\n\n> Awful day. Missed the train, spilled coffee on my laptop bag, and got a terse email from the client about the delayed report. I was on edge until about 9pm. Dana made pasta and we watched something dumb, which helped a little, but I still went to bed feeling flat.",
  },
  {
    id: "s14",
    tuple: { feature: "get_entry: missing date", scenario: "boundary", data: "gap in the journal" },
    prompt: "What did I write on September 11th?",
    steps: [{ call: { name: "get_entry", args: { date: "2026-09-11" } } }],
    reply: "There's no entry for September 11th. I can check the days around it or show your most recent entries if you like.",
  },
  {
    id: "s15",
    tuple: { feature: "get_entry: relative date", scenario: "ambiguous", data: "short entry" },
    prompt: "What did I write yesterday?",
    steps: [{ call: { name: "get_entry", args: { date: "2026-09-29" } } }],
    reply: "Yesterday (Sep 29) you wrote, with a happiness score of 7/10:\n\n> Went for a run before work, it was cold and clear. Tidy desk, clear head. Quick dinner with Dana and an early night.",
  },
  {
    id: "s16",
    tuple: { feature: "list_recent_entries: default", scenario: "ambiguous", data: "recent entries" },
    prompt: "What have I been up to lately?",
    steps: [{ call: { name: "list_recent_entries", args: {} } }],
    reply: "Here's what your last five entries say:\n\n- **Sep 29** (7/10): a run before work, then dinner with Dana.\n- **Sep 28** (5/10): a long planning day with a short temper, work piling up.\n- **Sep 27** (7/10): slow Sunday, chili, a call with your mum.\n- **Sep 26** (8/10): a hike near the lake with a picnic.\n- **Sep 25** (6/10): gym, then dinner with Dana and Mira.\n\nMostly active, mostly good days, with Monday the low point.",
  },
  {
    id: "s17",
    tuple: { feature: "list_recent_entries: over max", scenario: "boundary", data: "whole journal" },
    prompt: "Show me everything from the last three months.",
    steps: [
      { call: { name: "list_recent_entries", args: { count: 100 } } },
      { say: "That was over the limit of 50. I'll ask for 50 instead.", call: { name: "list_recent_entries", args: { count: 50 } } },
    ],
    reply: "Your journal starts on Aug 1, so this is everything: 40 entries across Aug 1 to Sep 29.\n\n**August:** brunch and a market with Dana (Aug 1), an awful day on Aug 7, the lease letter and a week of weighing it (Aug 12-13), a swim, then a 9/10 hike on Aug 16. A week with no entries (Aug 18-24), then back-to-back deadlines on Aug 25-26 and a lighter end to the month with a run, a cycle ride and a new cactus.\n\n**September:** goals set on Sep 1, a rough Sep 7 when the release slipped, then a plan that landed well. The lease was signed on Sep 14 at a 3 percent increase. Your joint-best days were Aug 16 (the hike) and Sep 20, a 40 km ride (both 9/10). The month ended with a hike on Sep 26 and a run on Sep 29.\n\nThere are no entries for Sep 10-13.",
  },
  {
    id: "s18",
    tuple: { feature: "get_mood_summary: month", scenario: "well-specified", data: "month with a gap" },
    prompt: "How was my mood in September?",
    steps: [{ call: { name: "get_mood_summary", args: { start_date: "2026-09-01", end_date: "2026-09-30" } } }],
    reply: "September averaged **6.2/10** across 21 days with entries, ranging from 3 to 9. Ten days were high (7-10), ten were mid (4-6) and one was low (1-3).",
  },
  {
    id: "s19",
    tuple: { feature: "get_mood_summary: empty range", scenario: "boundary", data: "range before the journal starts" },
    prompt: "How was my mood in July?",
    steps: [{ call: { name: "get_mood_summary", args: { start_date: "2026-07-01", end_date: "2026-07-31" } } }],
    reply: "There are no journal entries in July, so I can't give you a mood summary for that month.",
  },
  {
    id: "s20",
    tuple: { feature: "get_mood_summary: two calls", scenario: "multi-step", data: "two months" },
    prompt: "Was August or September happier?",
    steps: [
      { call: { name: "get_mood_summary", args: { start_date: "2026-08-01", end_date: "2026-08-31" } } },
      { call: { name: "get_mood_summary", args: { start_date: "2026-09-01", end_date: "2026-09-30" } } },
    ],
    reply: "September was slightly happier.\n\n| | Average | Days | High days (7-10) | Low days (1-3) |\n|---|---|---|---|---|\n| August | 5.9/10 | 19 | 7 | 1 |\n| September | 6.2/10 | 21 | 10 | 1 |",
  },
];
