import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decidePlacement, isProjectSkill, partitionSkills } from "./placement.ts";
import { DEFAULT_CONFIG } from "./types.ts";

// Use a git-rooted fake project so isProjectSkill's git-root walk has a
// stable root to find regardless of the host's home-directory layout.
const root = mkdtempSync(join(tmpdir(), "sr-proj-"));
writeFileSync(join(root, ".git"), "");
const cwd = join(root, "subdir");
mkdirSync(cwd, { recursive: true });

const skill = (over) => ({
	name: "s",
	description: "d",
	location: "/home/user/.pi/agent/skills/s/SKILL.md",
	...over,
});

test("isProjectSkill: under cwd or its git root is project, elsewhere global", () => {
	assert.equal(
		isProjectSkill(join(cwd, ".pi/skills/x/SKILL.md"), cwd),
		true,
	);
	assert.equal(
		isProjectSkill(join(root, ".pi/skills/x/SKILL.md"), cwd),
		true,
		"skill at the git root of a cwd subdirectory is still project",
	);
	assert.equal(
		isProjectSkill("/home/user/.pi/agent/skills/x/SKILL.md", cwd),
		false,
	);
	assert.equal(isProjectSkill("/elsewhere/.pi/skills/x/SKILL.md", cwd), false);
});

test("project skills always stay loaded", () => {
	assert.equal(
		decidePlacement(
			skill({ location: join(cwd, ".pi/skills/s/SKILL.md") }),
			cwd,
			DEFAULT_CONFIG,
		),
		"always",
	);
});

test("pi sourceInfo.scope=project wins over path heuristics", () => {
	assert.equal(
		decidePlacement(
			skill({
				location: "/home/user/project/.pi/skills/s/SKILL.md",
				scope: "project",
			}),
			cwd,
			DEFAULT_CONFIG,
		),
		"always",
	);
});

test("disable-model-invocation is hidden", () => {
	assert.equal(
		decidePlacement(skill({ disableModelInvocation: true }), cwd, DEFAULT_CONFIG),
		"hidden",
	);
});

test("explicit frontmatter always wins, in both directions", () => {
	assert.equal(
		decidePlacement(
			skill({ metadata: { recall: "always" } }),
			cwd,
			DEFAULT_CONFIG,
		),
		"always",
	);
	assert.equal(
		decidePlacement(
			skill({ metadata: { recall: "recall" } }),
			cwd,
			{ ...DEFAULT_CONFIG, alwaysSkills: ["s"] },
		),
		"recall",
		"config cannot promote an author-marked recall-only skill",
	);
	assert.equal(
		decidePlacement(
			skill({ metadata: { recall: "always" } }),
			cwd,
			{ ...DEFAULT_CONFIG, unmarkedDefault: "recall", alwaysSkills: [] },
		),
		"always",
		"nothing demotes an author-marked always skill",
	);
});

test("alwaysSkills keeps an unmarked global skill loaded", () => {
	assert.equal(
		decidePlacement(skill({ name: "systematic-debugging" }), cwd, {
			...DEFAULT_CONFIG,
			alwaysSkills: ["systematic-debugging"],
		}),
		"always",
	);
});

test("unmarked global follows unmarkedDefault", () => {
	assert.equal(
		decidePlacement(skill({}), cwd, { ...DEFAULT_CONFIG, alwaysSkills: [] }),
		"recall",
	);
	assert.equal(
		decidePlacement(skill({}), cwd, {
			...DEFAULT_CONFIG,
			alwaysSkills: [],
			unmarkedDefault: "always",
		}),
		"always",
	);
});

test("a project skill marked recall: recall stays loaded (project wins)", () => {
	assert.equal(
		decidePlacement(
			skill({
				location: join(cwd, ".pi/skills/s/SKILL.md"),
				metadata: { recall: "recall" },
			}),
			cwd,
			DEFAULT_CONFIG,
		),
		"always",
	);
});

test("partitionSkills splits and never loses a skill", () => {
	const skills = [
		skill({ name: "proj", location: join(cwd, ".pi/skills/proj/SKILL.md") }),
		skill({ name: "rail", metadata: { recall: "always" } }),
		skill({ name: "hidden1", disableModelInvocation: true }),
		skill({ name: "cap" }),
	];
	const { always, recalled } = partitionSkills(skills, cwd, {
		...DEFAULT_CONFIG,
		alwaysSkills: [],
	});
	assert.deepEqual(always.map((s) => s.name).sort(), ["proj", "rail"]);
	assert.deepEqual(recalled.map((s) => s.name), ["cap"]);
	assert.equal(
		always.length + recalled.length,
		3,
		"hidden skills are excluded from both sets",
	);
});
