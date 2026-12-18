# Changelog

All notable user-facing changes to Usage Auto Resume are documented in this file.

## Unreleased

### Added

- Claude's gateway is also read from its settings files (`env.ANTHROPIC_BASE_URL` in the project's `.claude/settings.local.json`, `.claude/settings.json`, then `~/.claude/settings.json`) when the launch has none; only that one field is read. A row that cannot be verified says which gateway was found and is not trusted, or that none was found
- Added **Subscription gateways** in settings: agents that reach Claude or Codex through a listed local gateway follow the limit notice instead of being canceled as API billing
- Added **Start new resumes switched off**, so a new limit resume shows its time in the list, stays listed past it, and continues at once when you switch it on

- Added one global **Auto-resume all agents** switch at the top of the Auto Resume screen (the same value as **Auto-resume by default** in settings; it applies live to waiting resumes that follow the default)
- Agents with no lane are grouped by project on the Auto Resume screen; failed saves of the global and lane switches now show an error instead of success
- Added lane switches on the Auto Resume screen: agents are grouped by lane with an On / Off / Default per lane (it writes the matching rule), and the rules text editor moved there as a collapsed **Advanced rules** section; settings now point to the screen
- Added **If the limit hits now** on the Auto Resume screen (which agents would resume and why, with the thread choice inline) and an "N on" count beside the global switch in the sidebar row
- Added **Choose ahead of time**: per-lane rules in settings and an On / Off / Default choice on an agent's Auto Resume button decide whether a new resume starts on or off, and the list shows why

### Fixed

- Fixed gateway wording such as `This request would exceed your account's rate limit` not being recognised as a usage limit

## 1.4.5 - 2026-12-13

### Changed

- Changed the plugin to build against the Paseo 0.21 SDK; Paseo `>=0.16.0` hosts are still supported (#54)

### Fixed

- Fixed a limit stop missed while the plugin was not running being lost when Paseo 0.21 had closed the agent before the plugin started again; the startup scan now also recovers a closed agent from its saved limit error (#54)
- Fixed the **Auto Resume** screen and the conversation's **Auto Resume** button showing an outdated schedule after Paseo 0.21 reconnected to the same host, until the next change or the two-minute refresh (#54)

## 1.4.4 - 2026-12-08

### Fixed

- Fixed the extra instructions **Save** button in a conversation's **Auto Resume** panel being cut off and unreachable on short windows in Paseo 0.20 (#52)

## 1.4.3 - 2026-12-07

### Changed

- Changed the plugin to build against the Paseo 0.19 SDK; Paseo `>=0.16.0` hosts are still supported (#50)

### Fixed

- Fixed a second continue being sent to a conversation after a Paseo 0.19 daemon crash, when the prompt sent before the crash was recorded only in the conversation's timeline (#50)
- Fixed a conversation that switched provider on Paseo 0.19 getting a reservation from a late limit of the provider it left, or carrying over that provider's reservation, retry count or session (#50)

## 1.4.2 - 2026-11-28

### Added

- Added OpenCode Go usage checks with the OpenCode Console API key, falling back to the `opencode-go` key or `auth.json` only when the Console key is rejected (#46)

### Changed

- Changed Antigravity resumes to follow the limit notice and its bounded 15/30/60-minute retries instead of running `agy -p /usage` before sending (#46)
- Changed the plugin to Paseo's current hook and UI APIs, replacing the ones Paseo 0.18 deprecates (#46)

### Fixed

- Fixed Paseo-managed subagents being resumed on their own after a usage limit; their earlier reservations are canceled as `subagent managed by parent` (#45)
