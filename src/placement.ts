import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { Placement, RecallConfig, SkillInfo } from "./types.ts";

// Nearest ancestor of cwd containing .git, walking no higher than home:
// a dotfiles repo at $HOME must not reclassify every global skill (which
// lives under $HOME) as project-scoped.
export function findGitRoot(
	cwd: string,
	home: string = homedir(),
): string | undefined {
	let dir = resolve(cwd);
	const stop = resolve(home);
	while (dir !== stop && dir !== "/" && dir !== dirname(dir)) {
		if (existsSync(join(dir, ".git"))) return dir;
		dir = dirname(dir);
	}
	return undefined;
}

export function isProjectSkill(location: string, cwd: string): boolean {
	const under = (root: string): boolean => {
		const rel = relative(root, location);
		return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
	};
	if (under(cwd)) return true;
	const gitRoot = findGitRoot(cwd);
	return gitRoot !== undefined && under(gitRoot);
}

export function decidePlacement(
	skill: SkillInfo,
	cwd: string,
	config: RecallConfig,
): Placement | "hidden" {
	if (skill.disableModelInvocation) return "hidden";
	// pi's own origin classification is authoritative when present; path
	// containment under cwd/git root is the fallback.
	if (
		skill.scope === "project" ||
		(skill.scope === undefined && isProjectSkill(skill.location, cwd))
	)
		return "always";
	// Explicit frontmatter always wins — config can neither demote a
	// `recall: always` nor promote a `recall: recall`.
	if (skill.metadata?.recall === "always") return "always";
	if (skill.metadata?.recall === "recall") return "recall";
	if (config.alwaysSkills.includes(skill.name)) return "always";
	return config.unmarkedDefault;
}

export function partitionSkills(
	skills: SkillInfo[],
	cwd: string,
	config: RecallConfig,
): { always: SkillInfo[]; recalled: SkillInfo[] } {
	const always: SkillInfo[] = [];
	const recalled: SkillInfo[] = [];
	for (const s of skills) {
		const p = decidePlacement(s, cwd, config);
		if (p === "always") always.push(s);
		else if (p === "recall") recalled.push(s);
	}
	return { always, recalled };
}
