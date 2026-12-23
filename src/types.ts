export interface SkillInfo {
	name: string;
	description: string;
	location: string;
	metadata?: Record<string, string>;
	disableModelInvocation?: boolean;
	/** pi's sourceInfo.scope ("user" | "project" | "temporary") when available. */
	scope?: string;
}

export type Placement = "always" | "recall";

export interface RecallConfig {
	enabled: boolean;
	alwaysSkills: string[];
	topK: number;
	unmarkedDefault: Placement;
}

// Behavior rails ship always-loaded: they exist because the model does not
// know it needs them, so recall-only placement would silently drop them.
export const SEEDED_ALWAYS_SKILLS = [
	"systematic-debugging",
	"test-driven-development",
	"verification-before-completion",
	"receiving-code-review",
	"requesting-code-review",
	"concise-writing",
];

export const DEFAULT_CONFIG: RecallConfig = {
	enabled: true,
	alwaysSkills: [...SEEDED_ALWAYS_SKILLS],
	topK: 5,
	unmarkedDefault: "recall",
};
