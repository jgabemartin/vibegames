#!/usr/bin/env bash
# Rebuilds anthropic.min.js from the official SDK. Usage: bash bundle-sdk.sh <sdk version> (needs Node and npm)
set -euo pipefail
OUT="$(cd "$(dirname "$0")/.." && pwd)/anthropic.min.js"
TMP="$(mktemp -d)"
cd "$TMP"
npm init -y >/dev/null
npm install "@anthropic-ai/sdk@$1" esbuild
printf 'import Anthropic from "@anthropic-ai/sdk";\nwindow.AnthropicSDK = Anthropic;\n' > entry.js
npx esbuild entry.js --bundle --minify --format=iife --platform=browser --target=es2020 --legal-comments=none --outfile=out.js
{ echo "/* @anthropic-ai/sdk $1, Apache License 2.0 (anthropic-LICENSE.txt), Copyright Anthropic, PBC. Bundled for browsers by tools/bundle-sdk.sh */"; cat out.js; } > "$OUT"
echo "Wrote $OUT (temporary files are in $TMP)"
