import { readFileSync } from "node:fs";

export interface SkillHints {
	recallHint?: "always" | "recall";
	disableModelInvocation?: boolean;
}

// Minimal extractor for the two frontmatter keys this extension needs: pi's
// loaded-skill objects carry no `metadata` map, so the recall hint always
// comes from the file. Not a YAML parser; only reads the top-level
// frontmatter block of a SKILL.md.
export function readSkillHints(location: string): SkillHints {
	let text: string;
	try {
		text = readFileSync(location, "utf8");
	} catch {
		return {};
	}
	const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
	if (!fmMatch) return {};
	const fm = fmMatch[1];
	const hints: SkillHints = {};
	if (/^disable-model-invocation:\s*true\s*$/m.test(fm))
		hints.disableModelInvocation = true;
	const metaMatch = /^metadata:\s*\r?\n((?:[ \t]+\S[^\n]*\r?\n?)*)/m.exec(fm);
	if (metaMatch) {
		const r = /^[ \t]+recall:\s*["']?(always|recall)["']?\s*$/m.exec(
			metaMatch[1],
		);
		if (r) hints.recallHint = r[1] as "always" | "recall";
	}
	if (!hints.disableModelInvocation) hints.disableModelInvocation = false;
	if (hints.disableModelInvocation === false && hints.recallHint === undefined)
		return {};
	return hints;
}
