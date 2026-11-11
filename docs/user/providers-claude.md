# Claude

T3 Code drives your Claude Code installation, login, skills, and plugins. See [provider setup](./install.md#providers) for initial installation.

## Multiple accounts and presets

Isolate separate Claude accounts or router presets with distinct `CLAUDE_CONFIG_DIR` directories:

```bash
mkdir -p ~/.claude_personal
CLAUDE_CONFIG_DIR=~/.claude_personal claude auth login
```

Add a second Claude instance in **Settings → Providers** (or **Add Claude account** on mobile) pointing **CLAUDE_CONFIG_DIR path** to `~/.claude_personal` (leave empty for the default directory). Always use `CLAUDE_CONFIG_DIR` rather than `HOME` so system keychain paths stay intact.

- Existing threads can only switch between Claude instances sharing the same config directory.
- Put API keys and endpoint overrides in **Environment variables** (not **Launch arguments**).
- Paths in `--settings` and `--append-system-prompt-file` expand `~` to the server's home directory; other relative paths resolve from the thread's workspace.

### Continue a thread under another account (shadow home)

Give both instances the same **CLAUDE_CONFIG_DIR path** and set **Shadow home path** on the second one:

| Instance        | Binary path | CLAUDE_CONFIG_DIR path | Shadow home path     |
| --------------- | ----------- | ---------------------- | -------------------- |
| Claude Work     | `claude`    | Leave empty            | Leave empty          |
| Claude Personal | `claude`    | Leave empty            | `~/.claude_personal` |

The two fields play different roles. **CLAUDE_CONFIG_DIR path** is the shared home
and decides which instances count as the same Claude environment; **Shadow home
path** is the directory the CLI actually runs with, holding that account's
private files (`.credentials.json` and `.claude.json`). Instances with the same
`CLAUDE_CONFIG_DIR path` are compatible for continuation, so an existing thread
can switch between Claude Work and Claude Personal and resume natively under the
other account.

T3 Code does not yet link shared state into a Claude shadow home for you. Link
the shared directories back to the shared config dir so both accounts see the
same sessions, skills, and settings — the `projects` link is what makes
continuation work, since Claude Code sessions are local transcript files there:

```bash
# macOS / Linux
ln -s ~/.claude/projects ~/.claude_personal/projects
ln -s ~/.claude/skills   ~/.claude_personal/skills
ln -s ~/.claude/plugins  ~/.claude_personal/plugins
ln -s ~/.claude/settings.json ~/.claude_personal/settings.json
```

```text
:: Windows (no admin needed for directory junctions)
mklink /J %USERPROFILE%\.claude_personal\projects %USERPROFILE%\.claude\projects
mklink /J %USERPROFILE%\.claude_personal\skills   %USERPROFILE%\.claude\skills
mklink /J %USERPROFILE%\.claude_personal\plugins  %USERPROFILE%\.claude\plugins
mklink %USERPROFILE%\.claude_personal\settings.json %USERPROFILE%\.claude\settings.json
```

Never link `.credentials.json` or `.claude.json` — separate credentials are the
point.

MCP servers are shared for you. Claude Code saves them in `.claude.json`, so a
server added under one account would otherwise be missing for the other. Each
time T3 Code starts a Claude session on a shadow home, it moves any MCP servers
it finds in that shadow's `.claude.json` into the shared home's, then gives the
session the shared home's servers. When both define a server with the same name,
the shared home's definition is kept. This applies to sessions T3 Code starts; a
`claude` you run yourself against a shadow directory sees only that directory's
servers. Each account still signs in to a server separately.

If you instead put the account directory in **CLAUDE_CONFIG_DIR path** with
no shadow home, that instance stays a separate Claude environment, isolated
including its local conversation state, and the picker will not offer it for an
existing thread.

## Compact long conversations

- **Auto-compact threshold**: Set **Auto-compact after** (`100000`–`1000000` tokens) in the Claude instance settings to trigger summarization earlier without changing the model's context window.
- **Manual compaction**: Send `/compact` in chat.
- **Idle compaction (>200k tokens)**: Configure **Settings → Providers → Advanced → Compact idle threads** (overridable per instance):
  - **When you return** (default): Shows a **Compact** chip next to Send once Claude's prompt cache expires (~1 hour on subscriptions, 5 min on API/Bedrock/Vertex). Click it to switch to **Keep** if you want full history.
  - **Before the cache expires (beta)**: Automatically sends `/compact` shortly before the cache expires while history is still cached (falls back to **When you return** if missed).
  - **Never**: Disables idle compaction prompts.

## Steering, usage limits, and tasks

- **Steering**: Steered messages wait until Claude finishes its active tool calls, then enter the same turn (or queue for the next turn if Claude exits or drops them).
- **Usage limits**: Mid-turn limit hits display the window and reset time; Claude holds the turn until reset, or you can stop and resume later.
- **Task lists**: Add `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` in the instance's **Environment → Variables** to show Claude's task list progress in web and desktop threads.
- **Auto mode**: Uses Claude Code's native auto mode (disabled if `disableAutoMode` is set in Claude's managed, user, or project settings). See [Permission modes](./permission-modes.md).

## Skills and MCP sign-in

- **Skills**: Loaded from `<CLAUDE_CONFIG_DIR>/skills`, the project's `.claude/skills` (config dir wins on name collisions), and enabled Claude plugins (e.g. `plugin:review`). Invoke via `$`. Send `disable-model-invocation` skills one per message.
- **MCP OAuth**: When a Claude MCP server needs sign-in, click **Sign in** on the thread notice, approve in your browser, and paste the final redirect URL into T3 Code (**Finish sign-in**). Connectors added on `claude.ai` authenticate there instead.

## Claude in Chrome

To use the [Claude in Chrome extension](https://code.claude.com/docs/en/chrome) in T3 Code threads, add `--chrome` to **Launch arguments** in the Claude instance settings (applies to new sessions). Requires a direct Anthropic `/login` plan—not supported with API keys, `setup-token`, Bedrock/Vertex, or WSL.

## OpenRouter and local routers

Create a separate Claude instance with its own config directory (e.g. `~/.claude_openrouter`, after running `/logout` if it had a cached Anthropic login) and set **Environment variables**:

| Variable               | Value                                    |
| ---------------------- | ---------------------------------------- |
| `ANTHROPIC_BASE_URL`   | `https://openrouter.ai/api`              |
| `ANTHROPIC_AUTH_TOKEN` | Your OpenRouter API key (mark Sensitive) |
| `ANTHROPIC_API_KEY`    | Explicitly empty                         |

Add unlisted OpenRouter models via **Add custom model** in the instance settings. See the [OpenRouter Claude Code guide](https://openrouter.ai/docs/cookbook/coding-agents/claude-code-integration) or [Claude Code Router](https://github.com/musistudio/claude-code-router) for local router setup.
