import { test } from "node:test";
import assert from "node:assert/strict";
import { rank } from "./bm25.ts";

const docs = [
	{
		name: "jenkins",
		text: "jenkins Query monitor manage Jenkins jobs builds console output CI CD",
	},
	{
		name: "d2",
		text: "d2 Create D2 diagrams architecture flowcharts sequence diagrams",
	},
	{
		name: "k8s-logs",
		text: "k8s logs Fetch Kubernetes container logs stdout stderr pod job",
	},
];

test("relevant doc ranks first", () => {
	const hits = rank("check the jenkins build output", docs, 5);
	assert.equal(hits[0].name, "jenkins");
});

test("k limits results", () => {
	const hits = rank("logs", docs, 1);
	assert.equal(hits.length, 1);
});

test("no match returns empty; empty query returns empty", () => {
	assert.deepEqual(rank("zzzqqq", docs, 5), []);
	assert.deepEqual(rank("", docs, 5), []);
	assert.deepEqual(rank("anything", [], 5), []);
});

test("deterministic: repeated calls identical", () => {
	const a = rank("logs output", docs, 5);
	const b = rank("logs output", docs, 5);
	assert.deepEqual(a, b);
});

test("equal scores break ties by name", () => {
	const tied = [
		{ name: "zed", text: "alpha" },
		{ name: "abc", text: "alpha" },
	];
	const hits = rank("alpha", tied, 2);
	assert.deepEqual(
		hits.map((h) => h.name),
		["abc", "zed"],
	);
});

test("skill name itself is a strong query", () => {
	const hits = rank("d2", docs, 5);
	assert.equal(hits[0].name, "d2");
});
