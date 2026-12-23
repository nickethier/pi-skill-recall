# pi-skill-recall

A [Pi](https://pi.dev) extension that loads global skills on demand instead of
injecting the full skill catalog into every session's system prompt. Sessions
keep a small **always-on core** of skills fully loaded, list the rest of the
global catalog by name only, and get a **`skill_recall`** tool to pull in what
the task actually needs — reclaiming thousands of prompt tokens per session.

## Why

Every Pi session pays a fixed prompt tax for skill discovery: every installed
skill's name, description, and path is injected regardless of the task. With
hundreds of skills on disk, skill metadata alone can cost tens of thousands of
tokens per session while most skills go unused in any given thread.
`pi-skill-recall` makes unused global skills cost almost nothing.

## How it works

- `before_agent_start` reads the loaded-skill list from
  `systemPromptOptions.skills` and partitions it:
  - **stays loaded:** project-scoped skills (Pi's `sourceInfo.scope ===
    "project"`, or under the cwd/git root as fallback), globals explicitly
    marked `recall: always`, and any skill in `alwaysSkills`
  - **recall-only:** other globals, listed by name with a pointer to the tool
  - **excluded entirely:** `disable-model-invocation: true` skills — recall is
    still model-invocation, so an author's manual-only intent is honored
- The injected `<available_skills>` block is replaced with the always-on subset
  plus a compact `<recall_only_skills>` name list.
- `skill_recall(query, k)` runs BM25 over recall-only skills' name+description
  and returns matches with their `SKILL.md` paths; load a skill by `read`-ing
  its path, exactly as with any other skill.

**Fail-open guarantee:** if anything is unexpected — no skills block in the
prompt, missing/invalid config, or an unreadable `SKILL.md` — the extension
returns the prompt unchanged. The rewritten block is byte-deterministic for a
fixed skill set, preserving prompt caching.

## Install

Install from npm:

```bash
pi install npm:pi-skill-recall
```

Or install directly from git:

```bash
pi install git:github.com/nickethier/pi-skill-recall
```

Or try it for a single invocation without installing:

```bash
pi -e npm:pi-skill-recall
```

## Config

Two layers — global `~/.pi/agent/extensions/skill-recall.json`, overridden by
project `.pi/skill-recall.json`. Config is re-read every turn so edits apply
without restarting Pi.

```json
{
  "enabled": true,
  "topK": 5,
  "unmarkedDefault": "recall",
  "alwaysSkills": [
    "systematic-debugging",
    "test-driven-development",
    "verification-before-completion",
    "receiving-code-review",
    "requesting-code-review",
    "concise-writing"
  ]
}
```

| Key | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Master switch. `false` makes the extension a no-op (original prompt). |
| `topK` | `5` | Default `k` for `skill_recall`. |
| `unmarkedDefault` | `"recall"` | Placement for global skills with no `metadata.recall`. `"always"` keeps every unmarked global fully loaded (only explicitly-`recall` globals are demoted). |
| `alwaysSkills` | seeded rail list | Keep-loaded list by skill name; setting it **replaces** the seeded list. |

The `alwaysSkills` list above ships as the code default (`SEEDED_ALWAYS_SKILLS`
in `src/types.ts`): it keeps common behavior rails loaded on a fresh install.
Behavior rails exist because the model may not know it needs them, so recall
should not be their only path in.

**Explicit frontmatter always wins over config, in both directions:** config
can neither demote a `recall: always` skill nor promote a `recall: recall` one.

## Skill authors

Set an explicit hint in `SKILL.md` frontmatter (spec-legal `metadata` key):

```yaml
metadata:
  recall: always   # always in the prompt — behavior rails, cross-cutting rules
```

or `recall: recall` to force recall-only. Explicit frontmatter is never
overridden by config.

## Development

Requires Node.js >= 22.6 (native TypeScript type-stripping).

```bash
npm test        # runs node --test src/*.test.mjs
npm run typecheck
```

Smoke test against Pi:

```bash
pi -e ./src/index.ts -p "Use skill_recall to find diagram skills"
```
