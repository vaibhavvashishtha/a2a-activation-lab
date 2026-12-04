#!/usr/bin/env bash
# Checks your machine is ready for the lab: tools, git identity, Claude Code, free agent ports and the tests.
# For the model connection it only says what it finds; it never prints a key or a URL.
cd "$(dirname "$0")/.." || exit 1

fixes=()
ok()   { printf '  ✓ %s\n' "$1"; }
bad()  { printf '  ✗ %s\n' "$1"; fixes+=("$2"); }
info() { printf '  · %s\n' "$1"; }

echo "Doctor: a2a-activation-lab"
echo
echo "Tools"
if command -v node >/dev/null 2>&1; then
  major=$(node -p 'process.versions.node.split(".")[0]')
  if [ "$major" -ge 22 ]; then ok "node $(node -v)"; else bad "node $(node -v) is older than 22" "Install Node 22 or later (see docs/setup-laptop.md)"; fi
else
  bad "node not found" "Install Node 22 or later (see docs/setup-laptop.md)"
fi
if command -v npm >/dev/null 2>&1; then ok "npm $(npm -v)"; else bad "npm not found" "Install Node 22, which includes npm (see docs/setup-laptop.md)"; fi
if command -v git >/dev/null 2>&1; then ok "$(git --version)"; else bad "git not found" "Install git (see docs/setup-laptop.md)"; fi
if [ -n "$(git config user.email 2>/dev/null)" ]; then
  ok "git email set"
else
  bad "git email not set (your first commit would fail)" "Run: git config --global user.name \"Your Name\" and git config --global user.email \"you@example.com\""
fi
if command -v claude >/dev/null 2>&1 && claude --version >/dev/null 2>&1; then
  ok "claude $(claude --version 2>/dev/null | head -n 1)"
else
  bad "claude not found" "Install Claude Code (see docs/setup-laptop.md), then open a new terminal"
fi

echo
echo "Model connection (only whether something is set, never the value)"
settings_env=$(node -e 'try{const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(j.env&&typeof j.env==="object"&&Object.keys(j.env).some(k=>k.startsWith("ANTHROPIC_"))?"yes":"")}catch(e){}' "$HOME/.claude/settings.json" 2>/dev/null)
if [ -n "${ANTHROPIC_BASE_URL:-}" ]; then
  info "ANTHROPIC_BASE_URL is set in this shell"
elif [ -n "$settings_env" ]; then
  info "~/.claude/settings.json has an env block for the model endpoint"
else
  info "No endpoint set in this shell or in ~/.claude/settings.json: a normal Claude login is fine"
fi
info "To confirm: run claude, then /status, then /exit"

echo
echo "Agent ports"
for port in 4101 4102 4103; do
  if node -e 'const s=require("net").createServer();s.once("error",()=>process.exit(1));s.listen(Number(process.argv[1]),()=>s.close(()=>process.exit(0)))' "$port" 2>/dev/null; then
    ok "port $port is free"
  else
    bad "port $port is in use" "Stop whatever uses port $port (an old npm run agents? press Ctrl+C in that terminal)"
  fi
done

echo
echo "Project"
if [ ! -d node_modules ]; then
  bad "node_modules missing" "Run: npm ci"
elif npm test --silent >/tmp/a2a-doctor-test.log 2>&1; then
  ok "npm test passes"
else
  bad "npm test fails (see /tmp/a2a-doctor-test.log)" "Run: git switch main, then npm test, and read the first error"
fi

echo
if [ "${#fixes[@]}" -eq 0 ]; then
  echo "ALL GOOD"
else
  echo "Fix these, then run npm run doctor again:"
  i=1
  for f in "${fixes[@]}"; do echo "  $i. $f"; i=$((i + 1)); done
  exit 1
fi
