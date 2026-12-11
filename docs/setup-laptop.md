# Laptop setup

You need Node 22 or later, Git and Claude Code. On Windows, use **Git Bash** for every command in this repo.

Step-by-step guides for Windows, Ubuntu and GitHub Codespaces, including the free GitHub Copilot option: [ainative-setup](https://github.com/vaibhavvashishtha/ainative-setup).

## 1. Tools

| Tool | Install | Check |
|---|---|---|
| Node 22+ (includes npm) | https://nodejs.org (LTS) | `node -v` → v22 or later |
| Git | https://git-scm.com (Windows: Git for Windows, which includes Git Bash) | `git --version` |
| Claude Code | https://docs.claude.com/en/docs/claude-code | `claude --version` |

Open a new terminal after installing, so the new commands are on your PATH.

## 2. Git identity

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

## 3. The model endpoint (only if your course gave you one)

If you sign in to Claude normally, skip this step.

If the course gave you a model endpoint and a personal key, put them in `~/.claude/settings.json` (create it if it
doesn't exist; on Windows it's `C:\Users\<you>\.claude\settings.json`). Keep any other keys already in the file:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "https://<the endpoint from your course>",
    "ANTHROPIC_AUTH_TOKEN": "<your personal key>",
    "ANTHROPIC_API_KEY": ""
  }
}
```

`ANTHROPIC_API_KEY` stays empty on purpose, so Claude Code uses the token above. The key is yours: never commit it,
paste it in chat or put it in this repo.

## 4. The repo

```bash
git clone https://github.com/vaibhavvashishtha/a2a-activation-lab.git
cd a2a-activation-lab
npm ci
npm run pin-sonnet
npm run doctor        # ends with ALL GOOD
claude                # then /status (shows your model and endpoint), then /exit
```

`npm run pin-sonnet` sets Claude Code's model to Sonnet in `~/.claude/settings.json` and keeps your other settings.

## Fixes

| Doctor says | Do this |
|---|---|
| node is older than 22 | Install the current LTS from nodejs.org, open a new terminal |
| git email not set | Step 2 |
| claude not found | Install Claude Code, open a new terminal |
| port 4101 is in use | An old `npm run agents` is still running: Ctrl+C in that terminal (or close it) |
| node_modules missing | `npm ci` |
| npm test fails | `git switch main && npm ci && npm test`, then read the first error |

npm 11 may print an `allow-scripts` warning about `esbuild` during `npm ci`. It's harmless: everything still works.
