import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONFIG, type RecallConfig } from "./types.ts";

type RawConfig = Partial<{
	enabled: boolean;
	alwaysSkills: string[];
	topK: number;
	unmarkedDefault: string;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((v) => typeof v === "string");
}

function defaultAgentDir(): string {
	return (
		process.env.PI_CODING_AGENT_DIR ??
		join(process.env.HOME ?? ".", ".pi", "agent")
	);
}

function readConfigFile(path: string): RawConfig {
	let parsed: unknown;
	try {
		parsed = JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return {};
	}
	if (!isRecord(parsed)) {
		console.error(`[skill-recall] Ignoring ${path}: expected a JSON object`);
		return {};
	}
	const raw: RawConfig = {};
	if (typeof parsed.enabled === "boolean") raw.enabled = parsed.enabled;
	if (isStringArray(parsed.alwaysSkills)) raw.alwaysSkills = parsed.alwaysSkills;
	if (
		typeof parsed.topK === "number" &&
		Number.isInteger(parsed.topK) &&
		parsed.topK > 0
	)
		raw.topK = parsed.topK;
	if (parsed.unmarkedDefault !== undefined) {
		if (
			parsed.unmarkedDefault === "always" ||
			parsed.unmarkedDefault === "recall"
		) {
			raw.unmarkedDefault = parsed.unmarkedDefault;
		} else {
			// A typo here would silently demote every unmarked skill to
			// recall-only; make it loud instead.
			console.error(
				`[skill-recall] Ignoring ${path}: unrecognized unmarkedDefault ${JSON.stringify(parsed.unmarkedDefault)}`,
			);
		}
	}
	return raw;
}

/**
 * Two-layer config, matching the repo convention: global
 * `~/.pi/agent/extensions/skill-recall.json`, overridden by project
 * `.pi/skill-recall.json`. Missing/garbage layers are ignored (fail-open).
 */
export function loadConfig(
	cwd: string,
	agentDir: string = defaultAgentDir(),
): RecallConfig {
	const globalConfig = readConfigFile(
		join(agentDir, "extensions", "skill-recall.json"),
	);
	const projectConfig = readConfigFile(join(cwd, ".pi", "skill-recall.json"));
	const merged: RawConfig = { ...globalConfig, ...projectConfig };
	return {
		enabled: merged.enabled ?? DEFAULT_CONFIG.enabled,
		alwaysSkills: merged.alwaysSkills ?? [...DEFAULT_CONFIG.alwaysSkills],
		topK: merged.topK ?? DEFAULT_CONFIG.topK,
		unmarkedDefault:
			(merged.unmarkedDefault as RecallConfig["unmarkedDefault"]) ??
			DEFAULT_CONFIG.unmarkedDefault,
	};
}
