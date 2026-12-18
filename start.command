#!/bin/sh
set -eu
cd "$(dirname "$0")"
bundled="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
if [ -x "$bundled/node" ]; then
  PATH="$bundled:$PATH"
  export PATH
fi
if ! command -v node >/dev/null || [ ! -f node_modules/vite/bin/vite.js ]; then
  echo "Install Node.js 24 and run npm install in the project directory first."
  exit 1
fi
node node_modules/vite/bin/vite.js build
exec node --env-file-if-exists=.env server.mjs
