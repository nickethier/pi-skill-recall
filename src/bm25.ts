export interface RecallDoc {
	name: string;
	text: string;
}

export interface RecallHit {
	name: string;
	score: number;
}

function tokenize(s: string): string[] {
	return s
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
}

export function rank(query: string, docs: RecallDoc[], k: number): RecallHit[] {
	const qTerms = [...new Set(tokenize(query))];
	if (qTerms.length === 0 || docs.length === 0 || k <= 0) return [];
	const docTerms = docs.map((d) => tokenize(d.text));
	const avgLen =
		docTerms.reduce((a, t) => a + t.length, 0) / docTerms.length || 1;
	const df = new Map<string, number>();
	for (const terms of docTerms) {
		for (const t of new Set(terms)) df.set(t, (df.get(t) ?? 0) + 1);
	}
	const N = docs.length;
	const k1 = 1.5;
	const b = 0.75;
	const hits: RecallHit[] = docs.map((d, i) => {
		const terms = docTerms[i];
		const tf = new Map<string, number>();
		for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
		let score = 0;
		for (const q of qTerms) {
			const n = df.get(q) ?? 0;
			if (n === 0) continue;
			const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
			const f = tf.get(q) ?? 0;
			score +=
				(idf * (f * (k1 + 1))) /
				(f + k1 * (1 - b + (b * terms.length) / avgLen));
		}
		return { name: d.name, score };
	});
	return hits
		.filter((h) => h.score > 0)
		.sort((a, b2) => b2.score - a.score || a.name.localeCompare(b2.name))
		.slice(0, k);
}
