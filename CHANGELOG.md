# Changelog

All notable changes to Subio MCP will be documented here.

## 0.2.0 — 2026-08-24

- **Breaking:** renamed from `bubble-agent-mcp` to `subio-mcp`, matching the rebuilt Subio backend this server now talks to.
- **Breaking:** authentication is now a single Subio-issued `SUBIO_MCP_TOKEN` (workspace-scoped), replacing `BUBBLE_AGENT_API_KEY` + `BUBBLE_AGENT_PROJECT_ID`. There is no project id to configure - the token already resolves to one workspace.
- **Breaking:** the server now talks to `/v1/mcp/*` on the real Subio API instead of a `/v1/projects/{id}/...` shape that never existed.
- Removed `search_bubbles` and `compare_bubbles`: neither has a backing capability in the current API. `get_bubbles` no longer accepts `category`/`timeframe`/`min_score` for the same reason.
- Added `list_opportunities`: content generation now requires an opportunity id, since drafting is bound to a workspace's evaluated opportunities rather than a bare Bubble.
- `generate_content` now takes `opportunity_id` + `platform` (`x` or `linkedin`) instead of `bubble_id` + free-form `format`/`tone`/`goal`/`instructions`.

## 0.1.0 — 2026-08-05

- Initial open-source MCP server.
- Bubble discovery, search, details, comparison, and content drafting tools.
- Workspace profile resource.
- Claude, Codex, and Cursor configuration examples.
- Secure HTTPS-only remote API transport.
