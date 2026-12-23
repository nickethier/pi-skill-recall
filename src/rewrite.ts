import type { SkillInfo } from "./types.ts";

const SKILLS_BLOCK_RE = /<available_skills>[\s\S]*?<\/available_skills>/;

// Match pi's own escaping in formatSkillsForPrompt (dist/core/skills.js).
function escapeXml(s: string): string {
	return s
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

const byName = (a: SkillInfo, b: SkillInfo): number =>
	a.name.localeCompare(b.name);

export function renderSkillsBlock(
	always: SkillInfo[],
	recalled: SkillInfo[],
): string {
	const lines: string[] = [];
	lines.push("<available_skills>");
	for (const sk of [...always].sort(byName)) {
		lines.push("  <skill>");
		lines.push(`    <name>${escapeXml(sk.name)}</name>`);
		lines.push(`    <description>${escapeXml(sk.description)}</description>`);
		lines.push(`    <location>${escapeXml(sk.location)}</location>`);
		lines.push("  </skill>");
	}
	lines.push("</available_skills>");
	if (recalled.length > 0) {
		lines.push("");
		lines.push(
			"More skills are available on demand: call the skill_recall tool with a task description to get full metadata for matching skills, then read their SKILL.md to load them.",
		);
		lines.push("<recall_only_skills>");
		for (const sk of [...recalled].sort(byName))
			lines.push(escapeXml(sk.name));
		lines.push("</recall_only_skills>");
	}
	return lines.join("\n");
}

// Fail-open: a prompt without an available_skills block is returned unchanged.
export function rewriteSystemPrompt(
	prompt: string,
	always: SkillInfo[],
	recalled: SkillInfo[],
): string {
	if (!SKILLS_BLOCK_RE.test(prompt)) return prompt;
	return prompt.replace(SKILLS_BLOCK_RE, () => renderSkillsBlock(always, recalled));
}
