# Changelog

## 0.1.2

- Switch npm publishing workflow to OIDC Trusted Publishing only (remove `NPM_TOKEN` fallback).

## 0.1.1

- Document installing from npm (`pi install npm:pi-skill-recall`) in README.
- Update GitHub Actions workflows to `actions/checkout@v7` and `actions/setup-node@v7`.

## 0.1.0

- Initial standalone release of `pi-skill-recall`:
  - Partitions loaded skills into always-on core vs recall-only catalog on `before_agent_start`.
  - Registers the `skill_recall` tool backed by deterministic BM25 search over skill names and descriptions.
  - Supports two-layer JSON config (`~/.pi/agent/extensions/skill-recall.json` and `.pi/skill-recall.json`) and explicit `metadata.recall` frontmatter hints.
