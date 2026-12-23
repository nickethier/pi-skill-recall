import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.ts";
import { DEFAULT_CONFIG, SEEDED_ALWAYS_SKILLS } from "./types.ts";

// Lay out a fake agent dir + project cwd: global config at
// <agentDir>/extensions/skill-recall.json, project config at <cwd>/.pi/.
function layout({ global, project } = {}) {
	const root = mkdtempSync(join(tmpdir(), "sr-cfg-"));
	const agentDir = join(root, "agent");
	const cwd = join(root, "proj");
	mkdirSync(join(agentDir, "extensions"), { recursive: true });
	mkdirSync(join(cwd, ".pi"), { recursive: true });
	if (global !== undefined)
		writeFileSync(
			join(agentDir, "extensions", "skill-recall.json"),
			typeof global === "string" ? global : JSON.stringify(global),
		);
	if (project !== undefined)
		writeFileSync(
			join(cwd, ".pi", "skill-recall.json"),
			typeof project === "string" ? project : JSON.stringify(project),
		);
	return { agentDir, cwd };
}

test("no config files returns defaults (seeded rail list included)", () => {
	const { agentDir, cwd } = layout();
	const cfg = loadConfig(cwd, agentDir);
	assert.equal(cfg.enabled, true);
	assert.deepEqual(cfg.alwaysSkills, SEEDED_ALWAYS_SKILLS);
	assert.equal(cfg.topK, 5);
	assert.equal(cfg.unmarkedDefault, "recall");
});

test("garbage JSON is ignored, fail-open to defaults", () => {
	const { agentDir, cwd } = layout({ global: "not json {" });
	assert.deepEqual(loadConfig(cwd, agentDir), {
		...DEFAULT_CONFIG,
		alwaysSkills: [...SEEDED_ALWAYS_SKILLS],
	});
});

test("global layer applies; project layer overrides it", () => {
	const { agentDir, cwd } = layout({
		global: { topK: 3, alwaysSkills: ["systematic-debugging"] },
		project: { topK: 9 },
	});
	const cfg = loadConfig(cwd, agentDir);
	assert.equal(cfg.topK, 9, "project wins");
	assert.deepEqual(
		cfg.alwaysSkills,
		["systematic-debugging"],
		"global applies when project is silent",
	);
});

test("project can disable; junk values fall back per-field", () => {
	const { agentDir, cwd } = layout({
		project: { enabled: false, topK: -2, alwaysSkills: "nope" },
	});
	const cfg = loadConfig(cwd, agentDir);
	assert.equal(cfg.enabled, false);
	assert.equal(cfg.topK, DEFAULT_CONFIG.topK);
	assert.deepEqual(cfg.alwaysSkills, SEEDED_ALWAYS_SKILLS);
});

test("unmarkedDefault=always honored; junk value ignored loudly", () => {
	const good = layout({ global: { unmarkedDefault: "always" } });
	assert.equal(loadConfig(good.cwd, good.agentDir).unmarkedDefault, "always");
	const bad = layout({ global: { unmarkedDefault: "sometims" } });
	assert.equal(
		loadConfig(bad.cwd, bad.agentDir).unmarkedDefault,
		"recall",
		"typo falls back to the default rather than demoting silently",
	);
});
