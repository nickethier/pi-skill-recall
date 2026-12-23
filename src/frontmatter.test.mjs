import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSkillHints } from "./frontmatter.ts";

const tmp = (content) => {
	const p = join(mkdtempSync(join(tmpdir(), "sr-")), "SKILL.md");
	writeFileSync(p, content);
	return p;
};

test("reads recall hint nested under metadata", () => {
	const p = tmp(
		"---\nname: x\ndescription: d\nmetadata:\n  recall: always\n  other: v\n---\n# Body\n",
	);
	assert.deepEqual(readSkillHints(p), {
		recallHint: "always",
		disableModelInvocation: false,
	});
});

test("reads disable-model-invocation", () => {
	const p = tmp(
		"---\nname: x\ndescription: d\ndisable-model-invocation: true\n---\n",
	);
	assert.deepEqual(readSkillHints(p), { disableModelInvocation: true });
});

test("recall: recall value is honored", () => {
	const p = tmp("---\nname: x\ndescription: d\nmetadata:\n  recall: recall\n---\n");
	assert.equal(readSkillHints(p).recallHint, "recall");
});

test("no frontmatter, missing file, and unrelated recall keys yield no hints", () => {
	assert.deepEqual(readSkillHints(join(tmpdir(), "nope-sr.md")), {});
	assert.deepEqual(readSkillHints(tmp("# no frontmatter\n")), {});
	assert.deepEqual(
		readSkillHints(
			tmp("---\nname: x\ndescription: recall: always in prose\n---\n"),
		),
		{},
	);
});
