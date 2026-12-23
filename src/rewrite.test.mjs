import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSkillsBlock, rewriteSystemPrompt } from "./rewrite.ts";

const s = (name, description = `desc of ${name}`, location = `/skills/${name}/SKILL.md`) => ({
	name,
	description,
	location,
});

const PROMPT = `You are pi.\n\n<available_skills>\n  <skill>\n    <name>old</name>\n    <description>old desc</description>\n    <location>/x/SKILL.md</location>\n  </skill>\n</available_skills>\n\nCurrent working directory: /tmp`;

test("replaces the available_skills block, keeps surrounding prompt", () => {
	const out = rewriteSystemPrompt(PROMPT, [s("a")], [s("b")]);
	assert.ok(out.startsWith("You are pi."));
	assert.ok(out.endsWith("Current working directory: /tmp"));
	assert.ok(out.includes("<name>a</name>"));
	assert.ok(!out.includes("<name>old</name>"));
});

test("fail open: no skills block returns the input unchanged", () => {
	const p = "prompt without skills";
	assert.equal(rewriteSystemPrompt(p, [s("a")], [s("b")]), p);
});

test("deterministic: input order does not affect output", () => {
	const a = renderSkillsBlock([s("x"), s("y")], [s("m"), s("n")]);
	const b = renderSkillsBlock([s("y"), s("x")], [s("n"), s("m")]);
	assert.equal(a, b);
});

test("recall-only skills appear as names with tool pointer, not full metadata", () => {
	const out = renderSkillsBlock([s("core")], [s("longtail")]);
	assert.ok(out.includes("<name>core</name>"));
	assert.ok(out.includes("skill_recall"));
	assert.ok(out.includes("longtail"));
	assert.ok(!out.includes("desc of longtail"));
});

test("empty recall set omits the recall section", () => {
	const out = renderSkillsBlock([s("core")], []);
	assert.ok(!out.includes("recall_only_skills"));
});

test("descriptions are XML-escaped", () => {
	const out = renderSkillsBlock([s("esc", "a & b <c>")], []);
	assert.ok(out.includes("a &amp; b &lt;c&gt;"));
	assert.ok(!out.includes("a & b <c>"));
});

test("preserves literal JavaScript replacement markers in skill metadata", () => {
	const always = [s("replacement-syntax", "JavaScript replacement markers: $& and $$", "/skills/$$/SKILL.md")];
	const recalled = [s("recall-$$")];
	const rendered = renderSkillsBlock(always, recalled);
	assert.ok(rendered.includes("<description>JavaScript replacement markers: $&amp; and $$</description>"));
	assert.ok(rendered.includes("<location>/skills/$$/SKILL.md</location>"));
	assert.ok(rendered.includes("recall-$$"));
	const out = rewriteSystemPrompt(PROMPT, always, recalled);
	assert.equal(out, "You are pi.\n\n" + rendered + "\n\nCurrent working directory: /tmp");
	assert.ok(!out.includes("<name>old</name>"));
});
