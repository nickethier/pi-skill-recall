/**
 * skill-recall — load the global skill catalog on demand instead of always.
 *
 * pi injects every loaded skill's name+description+location into the system
 * prompt of every session. With hundreds of skills on disk, skill metadata
 * alone can consume tens of thousands of tokens per session while most skills
 * go unused in any given thread. This extension keeps a small always-on core
 * (project skills, explicit `recall: always` frontmatter, configured
 * `alwaysSkills`) fully injected, lists the rest of the global catalog by name
 * only, and registers a `skill_recall` tool (BM25 over name+description) so
 * the model pulls in what the task actually needs.
 *
 * Fail-open by design: missing skills block, missing/garbage config, or an
 * unreadable SKILL.md all leave pi's original behavior untouched. The rewrite
 * is byte-deterministic for a fixed skill set, preserving prompt caching.
 *
 * Configuration (two-layer):
 *   global  ~/.pi/agent/extensions/skill-recall.json
 *   project .pi/skill-recall.json   (overrides global)
 * Re-read on every turn, so edits apply without restarting pi.
 *
 * Example:
 * {
 *   "enabled": true,
 *   "topK": 5,
 *   "unmarkedDefault": "recall",
 *   "alwaysSkills": ["systematic-debugging", "test-driven-development"]
 * }
 *
 * `unmarkedDefault` is the placement for global skills with no explicit
 * `metadata: {recall: ...}` frontmatter: "recall" (default) or "always".
 * Explicit frontmatter always wins over config, in both directions.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { loadConfig } from "./config.ts";
import { partitionSkills } from "./placement.ts";
import { readSkillHints } from "./frontmatter.ts";
import { rank, type RecallDoc } from "./bm25.ts";
import { rewriteSystemPrompt } from "./rewrite.ts";
import type { RecallConfig, SkillInfo } from "./types.ts";

// Matches pi's Skill interface (name/description/filePath/disableModelInvocation
// are always present; Skill carries no frontmatter `metadata`, so the recall
// hint comes from readSkillHints). Aliases kept defensively.
interface RawSkill {
	name?: string;
	description?: string;
	filePath?: string;
	location?: string;
	path?: string;
	disableModelInvocation?: boolean;
	"disable-model-invocation"?: boolean;
	sourceInfo?: { scope?: string };
}

export function registerSkillRecall(
	pi: ExtensionAPI,
	getConfig: (cwd: string) => RecallConfig,
): void {
	let corpus: SkillInfo[] = [];

	pi.on("before_agent_start", (event, ctx) => {
		// Clear first so an early return (disabled / no skills) can never
		// serve the corpus from a previous turn.
		corpus = [];
		const config = getConfig(ctx.cwd);
		if (!config.enabled) return;
		const raw = (
			(event.systemPromptOptions as { skills?: RawSkill[] } | undefined)
				?.skills ?? []
		)
			.map((r): SkillInfo | null => {
				const location = r.filePath ?? r.location ?? r.path;
				if (!r.name || !location) return null;
				const hints = readSkillHints(location);
				return {
					name: r.name,
					description: r.description ?? "",
					location,
					metadata: hints.recallHint
						? { recall: hints.recallHint }
						: undefined,
					disableModelInvocation:
						r.disableModelInvocation ??
						r["disable-model-invocation"] ??
						hints.disableModelInvocation,
					scope: r.sourceInfo?.scope,
				};
			})
			.filter((s): s is SkillInfo => s !== null);
		if (raw.length === 0) return;
		const { always, recalled } = partitionSkills(raw, ctx.cwd, config);
		corpus = recalled;
		if (recalled.length === 0) return;
		return {
			systemPrompt: rewriteSystemPrompt(
				event.systemPrompt,
				always,
				recalled,
			),
		};
	});

	pi.registerTool({
		name: "skill_recall",
		label: "Skill Recall",
		description:
			"Search skills that are not already loaded in the system prompt. Returns matching skills with name, description, and SKILL.md path; use the read tool on the path to load the skill's full instructions.",
		parameters: Type.Object({
			query: Type.String({
				description:
					"Task description or keywords to match skills against",
			}),
			k: Type.Optional(
				Type.Number({
					description: "Maximum number of results (default 5)",
				}),
			),
		}),
		async execute(_toolCallId, params) {
			const config = getConfig(process.cwd());
			const docs: RecallDoc[] = corpus.map((s) => ({
				name: s.name,
				text: `${s.name}\n${s.description}`,
			}));
			const k =
				typeof params.k === "number" && params.k > 0
					? Math.floor(params.k)
					: config.topK;
			const byName = new Map(corpus.map((s) => [s.name, s]));
			const results = rank(params.query, docs, k).map((h) => ({
				name: h.name,
				description: byName.get(h.name)?.description ?? "",
				path: byName.get(h.name)?.location ?? "",
			}));
			return {
				content: [
					{
						type: "text",
						text:
							results.length === 0
								? "No matching skills."
								: JSON.stringify(results, null, 2),
					},
				],
				details: {},
			};
		},
	});
}

export default function skillRecall(pi: ExtensionAPI): void {
	registerSkillRecall(pi, (cwd) => loadConfig(cwd));
}
