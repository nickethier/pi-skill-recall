import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerSkillRecall } from "./index.ts";
import { DEFAULT_CONFIG } from "./types.ts";

// Minimal host capturing what the extension registers. The logic under test
// is the extension's real handler/tool wiring; only pi's host API is doubled.
function makeHost() {
	const handlers = {};
	const tools = new Map();
	const pi = {
		on: (event, fn) => {
			handlers[event] = fn;
		},
		registerTool: (def) => {
			tools.set(def.name, def);
		},
	};
	return { handlers, tools, pi };
}

const PROMPT = `System.
<available_skills>
  <skill>
    <name>placeholder</name>
  </skill>
</available_skills>
Rest.`;

function skillMd(dir, frontmatter = "") {
	const p = join(dir, "SKILL.md");
	writeFileSync(p, `${frontmatter}# body\n`);
	return p;
}

function eventWith(skills, prompt = PROMPT) {
	return { systemPrompt: prompt, systemPromptOptions: { skills } };
}

const freshCwd = () => mkdtempSync(join(tmpdir(), "sr-cwd-"));
const cfg = (over = {}) => () => ({ ...DEFAULT_CONFIG, ...over });

test("disabled config: handler is a no-op and the tool finds nothing", async () => {
	const { handlers, tools, pi } = makeHost();
	registerSkillRecall(pi, cfg({ enabled: false }));
	const cwd = freshCwd();
	const dir = mkdtempSync(join(tmpdir(), "sr-skill-"));
	const result = handlers.before_agent_start(
		eventWith([
			{ name: "d2", description: "diagrams", filePath: skillMd(dir) },
		]),
		{ cwd },
	);
	assert.equal(result, undefined);
	const out = await tools
		.get("skill_recall")
		.execute("t", { query: "diagrams" });
	assert.equal(out.content[0].text, "No matching skills.");
});

test("disable-model-invocation skills never reach the corpus or the rewrite", async () => {
	const { handlers, tools, pi } = makeHost();
	registerSkillRecall(pi, cfg());
	const cwd = freshCwd();
	const dir = mkdtempSync(join(tmpdir(), "sr-skill-"));
	const hiddenPath = skillMd(
		dir,
		"---\nname: hidden-skill\ndescription: secret handshakes\ndisable-model-invocation: true\n---\n",
	);
	const result = handlers.before_agent_start(
		eventWith([
			{
				name: "hidden-skill",
				description: "secret handshakes",
				filePath: hiddenPath,
			},
		]),
		{ cwd },
	);
	// hidden was the only skill → nothing recallable → prompt untouched.
	assert.equal(result, undefined);
	const out = await tools
		.get("skill_recall")
		.execute("t", { query: "secret handshakes" });
	assert.equal(out.content[0].text, "No matching skills.");
});

test("recallable globals leave the prompt catalog but are served by the tool", async () => {
	const { handlers, tools, pi } = makeHost();
	registerSkillRecall(pi, cfg({ alwaysSkills: [] }));
	const cwd = freshCwd();
	const dir = mkdtempSync(join(tmpdir(), "sr-skill-"));
	const globalPath = skillMd(dir);
	const projDir = join(cwd, ".pi", "skills", "proj");
	const projPath = join(projDir, "SKILL.md");
	mkdirSync(projDir, { recursive: true });
	writeFileSync(projPath, "# proj\n");
	const result = handlers.before_agent_start(
		eventWith([
			{
				name: "proj-skill",
				description: "project local",
				filePath: projPath,
			},
			{ name: "d2", description: "diagram authoring", filePath: globalPath },
		]),
		{ cwd },
	);
	assert.ok(result.systemPrompt.includes("<name>proj-skill</name>"));
	assert.ok(!result.systemPrompt.includes("<name>d2</name>"));
	assert.ok(result.systemPrompt.includes("<recall_only_skills>"));
	const out = await tools
		.get("skill_recall")
		.execute("t", { query: "diagram" });
	const parsed = JSON.parse(out.content[0].text);
	assert.equal(parsed[0].name, "d2");
	assert.equal(parsed[0].path, globalPath);
});

test("a turn with no skills clears the corpus (stale-corpus regression)", async () => {
	const { handlers, tools, pi } = makeHost();
	registerSkillRecall(pi, cfg({ alwaysSkills: [] }));
	const cwd = freshCwd();
	const dir = mkdtempSync(join(tmpdir(), "sr-skill-"));
	handlers.before_agent_start(
		eventWith([
			{ name: "d2", description: "diagrams", filePath: skillMd(dir) },
		]),
		{ cwd },
	);
	handlers.before_agent_start(eventWith([]), { cwd });
	const out = await tools
		.get("skill_recall")
		.execute("t", { query: "diagrams" });
	assert.equal(out.content[0].text, "No matching skills.");
});

test("prompt without an available_skills block passes through unchanged", () => {
	const { handlers, pi } = makeHost();
	registerSkillRecall(pi, cfg({ alwaysSkills: [] }));
	const cwd = freshCwd();
	const dir = mkdtempSync(join(tmpdir(), "sr-skill-"));
	const prompt = "System prompt with no skills block.";
	const result = handlers.before_agent_start(
		eventWith(
			[{ name: "d2", description: "diagrams", filePath: skillMd(dir) }],
			prompt,
		),
		{ cwd },
	);
	assert.equal(result.systemPrompt, prompt);
});
