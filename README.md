# Usage Auto Resume

**Let Auto Resume handle the wait for usage limits to reset.**

A [Paseo](https://paseo.sh) plugin that automatically asks the same Codex, Claude, Antigravity, or OpenCode agent to continue unfinished work after a usage limit resets. Step away without coming back just to send “continue.”

[한국어](README.ko.md)

![Automatic resume reservations grouped by day, with extra instructions, a background agent, switches and recent activity](assets/auto-resume.png)

Actual Paseo web interface with sample reservations. Each row shows what is scheduled to continue or waiting for verification, and recent activity shows how earlier resumes ended.

- **Pick up in the same conversation.** When a supported agent stops at a usage limit, a resume is scheduled for you.
- **See what comes next.** Check upcoming resumes across providers and workspaces. Reservations survive daemon and plugin restarts.
- **Adjust when you need to.** Skip a resume, move it, add instructions for it, or resume right away.

## Requirements

- **Paseo daemon and app 0.16.0 or later**, with plugins enabled in **Settings → Plugins**.
- The provider CLI already signed in on the daemon host, and the host kept awake.
- **OpenCode 2.2.2 or later** for OpenCode agents.
- On Paseo 0.17+, a custom Antigravity command must include `acp`, as Paseo requires. Codex agents started under Paseo 0.16 need Codex CLI 0.121.0 or later to be reopened by Paseo 0.17+.

| Provider | Before sending |
| --- | --- |
| Codex | Checks that your ChatGPT subscription has usage left, also for a workspace access token (`CODEX_ACCESS_TOKEN`). |
| Claude | Checks that your claude.ai subscription has usage left. With a setup token (`CLAUDE_CODE_OAUTH_TOKEN`), which cannot read usage, follows the limit message. |
| Antigravity | Follows the limit message (no quota check). |
| OpenCode | Go: checks the Go usage windows. Free models: waits for the reset time OpenCode recorded with the free-usage limit. |

Agents billed through an API key or another billing route, and subagents created by another agent, are not resumed (their parent agent manages them).

## Install

```bash
paseo plugin install github:babo-jeonguk/paseo-usage-auto-resume
```

## Use

1. Open **Auto Resume** from the sidebar. The list stays empty until an agent hits a usage limit.
2. Keep using your agents as usual. When one stops at its limit, a resume appears in the list.
3. At the scheduled time, the agent is asked to continue in the same conversation.

Sending your own message to the agent, or archiving it, cancels its resume. So does the agent waiting for your permission when the resume is due.

In the list, each resume has:

- **Switch:** turn it off to skip this resume; turn it back on before its time to restore it.
- **+10m / time:** delay it by ten minutes, or select the time to enter another one.
- **Extra instructions:** add something to tell the agent with this continue. They are sent once.
- **Open:** go to the conversation.

The header switch turns every shown resume off or on together. **Recent activity** below the list shows how resumes ended in the last 24 hours.

A conversation with a resume also shows an **Auto Resume** button next to the message box. Use it to manage that resume without leaving the conversation, or select **Resume now** if the limit lifted early.

![The Auto Resume panel in a conversation stopped at its limit, with delay buttons, extra instructions and Resume now](assets/composer.png)

A resume waiting for verification means the plugin couldn't confirm your account or usage yet; it checks again at the time shown.

## Settings

Open **Settings → Plugins → Usage Auto Resume**; its settings are on the plugin's page.

![Settings with the background agents switch, and a switch and account for each provider](assets/settings.png)

- **Providers:** turn resumes on or off for each provider, including profiles such as `claude-main` or `codex-sub`. Turning one off cancels its pending resumes.
- **Resume background agents:** off by default. Turn it on to include agents Paseo hides from its lists and agents in background workspaces; turning it off cancels their pending resumes.
- **Start new resumes switched off:** off by default. Turn it on and each new limit resume appears in the list with its time, switched off. It stays listed past that time, marked as waiting for you, and is never skipped; switch it on and it continues at once. A later limit stop on the same agent replaces it with a new time (still switched off). Overload retries (Labs) are not affected and stay on. A resume you switch off yourself is still skipped at its time.
- **Subscription gateways:** see [Subscription gateways](#subscription-gateways).
- **Continue prompt:** see the message sent to the agent and replace it. **Reset to default** brings back the built-in one, which also asks the agent to resume its unfinished subagents.

## Choose ahead of time

Decide before an agent stops whether its resume starts on or off.

**One global switch.** At the top of the **Auto Resume** screen, **Auto-resume all agents** is On or Off. It is the same value as **Settings → Auto-resume by default**. Off: a new limit resume shows its time in the list but waits for you; it stays listed past its time, and switching it on sends at once. On: resumes continue by themselves. It applies live: switching it changes every waiting resume that still follows the default (the list says `Default`), and an overdue one switched On resumes immediately. Overload retries (Labs) are not affected.

**Exceptions that override it, both ways.** The first of these that applies decides a new resume:

1. **The thread's own choice.** On an agent's **Auto Resume** button in the composer (also before it has a resume): **On / Off / Default**. Stored per agent, kept across restarts, removed when the agent is archived.
2. **The first matching lane rule**: on the Auto Resume screen each lane has its own On / Off / Default (below). Rules are plain lines in **Advanced rules** (collapsed under the lanes), one rule per line, `label=value` (several joined by commas must all match) then `on` or `off`, e.g. `lane=b on` or `effort=retro-fixes,lane=h off`. Subagents are never resumed, as before.
3. **The global switch.**

An Off rule keeps its lane off while the global switch is On; an On rule keeps it on while the global switch is Off. Changing a rule or a thread choice also updates waiting resumes that follow it (or a lower layer), but never one you switched or re-timed by hand (`Switched by you`). Each resume in the list says why it started that way: `Set for this thread`, `Rule lane=b`, `Default` or `Switched by you`.

**Lanes on the dashboard.** Under the global switch, **If the limit hits now** groups running agents by their `lane` label (the title adds `effort` when present, e.g. `Lane b · redesign-pages-2026-12`; agents without a lane are grouped by project, using Paseo's project name or else the last folder of the agent's directory, and **No project** if neither is known; a project header shows how many of its agents would resume and has no switch, only the per-thread choices). Each lane header shows how many of its agents would resume and has On / Off / Default: it writes or removes the rule `lane=b` (always `effort=redesign,lane=b` when the agents carry an `effort` label, so one lane's switch never reaches another effort's agents, including ones not shown here; with two efforts under one lane letter, an agent with no effort label has no lane switch) in the same rules list **Advanced rules** edits, so precedence and live updates are unchanged and other rules are left alone. A lane whose agents are decided by a rule with other labels says "set by an advanced rule"; edit that one in Advanced rules. Settings only points here: lane and thread switches are on the Auto Resume screen.

**See it in one place.** Under the switch, **If the limit hits now** lists every running agent, and every idle one updated within 12 hours (archived agents and subagents are left out), with its `effort`/`lane` labels and what a limit now would do: On or Off and why (`thread`, `rule lane=b`, `default`). Each row opens the agent and has the same On / Off / Default thread choice. The Auto Resume row in the sidebar shows how many would resume (for example `3 on`) beside the global switch. On an agent with no resume yet, the composer button names the deciding layer when it is a rule (`Auto Resume: rule lane=b`). A thread set to **Off** also gets no overload retry. Rule labels and values match without regard to case. Only the 200 most recently updated agents are listed.

Overnight example: set the global switch Off, add `lane=b on` and `lane=h on`; those two lanes resume by themselves and everything else waits. In the morning remove the two rules. Or leave the global switch On for all agents and add `lane=x off` for lanes that must wait.

## Subscription gateways

By default an agent that reaches Claude or Codex through a custom base URL (`ANTHROPIC_BASE_URL`, `OPENAI_BASE_URL`, or a Codex `model_provider` with its own `base_url`) is treated as API billing and its resumes are canceled. If that URL is a local gateway you run in front of your own subscription (for example CLIProxyAPI), list it under **Settings → Subscription gateways**, one base URL per line.

Claude Code often keeps its proxy in its settings files rather than the environment. When the agent's launch has no `ANTHROPIC_BASE_URL`, the plugin reads only `env.ANTHROPIC_BASE_URL` from `<project>/.claude/settings.local.json`, `<project>/.claude/settings.json`, then `<CLAUDE_CONFIG_DIR or ~/.claude>/settings.json` (first found wins; enterprise-managed settings are not read). The file is parsed in memory (files over 1 MiB are skipped) and only that one value is kept; nothing else from it, including any token, is stored, logged, hashed or sent.

- Matching compares scheme, host and port only; a trailing slash or `/v1` does not matter, and `http://127.0.0.1:8317` and `http://127.0.0.1:8317/v1` are the same gateway. `localhost`, `127.0.0.1` and `[::1]` with the same scheme and port count as one gateway. Only `scheme://host:port` is saved; any credentials, path or query you type are dropped.
- An agent behind a listed gateway follows the limit notice, like an Antigravity agent: the plugin schedules the reset the notice states (for example `retry after 57m52s`) and, with no stated time, retries a bounded number of times (the same delays as other resumes whose usage windows are not used up). The plugin itself never reads or sends the gateway's credentials, and its account and usage are not checked (for Codex it asks `codex app-server` for the resolved provider config only).
- The list is empty by default, which leaves every agent as before.
- Gateway wording such as `This request would exceed your account's rate limit` counts as a renewable limit.

A check of the gateway's own remaining quota before sending is not implemented yet (TODO).

## Update

```bash
paseo plugin update usage-auto-resume
```

## Remove

```bash
paseo plugin remove usage-auto-resume
```

This also deletes the plugin's settings. Reservations and recent activity stay in `plugin-data/usage-auto-resume` in your Paseo home (`~/.paseo` by default); delete that folder to remove them too.

## Your data

- The plugin reads your agents' state, their recent limit messages and when recent prompts were sent, your provider CLI sign-ins and OpenCode's local database and auth file on the daemon host.
- Codex, Claude and OpenCode Go usage checks contact the provider's account service and don't use any model turns. Sign-in tokens and OpenCode's Console or Go keys are never saved or logged.
- Free OpenCode models use the limit time OpenCode recorded in its local database.
- Reservations, extra instructions and a changed continue prompt are stored on the daemon host. Extra instructions are deleted once sent.
- The continue message goes through Paseo to your existing agent, like a message you send yourself.

## More

[Behavior, data access and troubleshooting](docs/behavior.md) has the exact rules. To contribute, see [development and registry submission](docs/development.md). Ideas for more providers and handoffs are in [#3](https://github.com/babo-jeonguk/paseo-usage-auto-resume/issues/3) and [#4](https://github.com/babo-jeonguk/paseo-usage-auto-resume/issues/4).

## Credits and license

[MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md). Inspired by [chat-resume](https://github.com/panrafal/paseo-plugins/tree/main/chat-resume), [paseo-continuity](https://github.com/keefeere/paseo-continuity), [paseo-limits](https://github.com/ortschun/paseo-limits) and [paseo-defer](https://github.com/tomgrin10/paseo-defer).
