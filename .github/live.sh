#!/usr/bin/env bash
# Puts Fella live, watches him for two minutes, and goes back to the version before if he doesn't answer well.
# Usage: live.sh <secrets file>. PAUSE is only for the test.
set -u
pause="${PAUSE:-5}"; tries="${TRIES:-24}"
read_var() { node -p "require('fs').readFileSync('wrangler.jsonc','utf8').match(/\"$1\": \"([^\"]+)\"/)[1]"; }
url=$(read_var APP_URL)
running() { npx wrangler deployments status --json 2>/dev/null | node -e 'let t="";process.stdin.on("data",d=>t+=d).on("end",()=>{try{const v=JSON.parse(t.slice(t.indexOf("{"))).versions;process.stdout.write(v.sort((a,b)=>b.percentage-a.percentage)[0].version_id)}catch{}})'; }
before=$(running)
npx wrangler deploy --secrets-file "$1" || exit 1
# Four good answers in a row, so an answer from the old version, still on its way out, isn't taken for the new one.
well() { local good=0; for _ in $(seq "$tries"); do sleep "$pause"; if [ "$(curl -s -m 8 "$url/api/up" || true)" = '{"ok":true}' ]; then good=$((good + 1)); [ "$good" -ge 4 ] && return 0; else good=0; fi; done; return 1; }
# He then tries his own sign-in, one yes card and one short answer, and says how it went. No answer is a no: then his timer has stopped.
tries_it() { local v="$1" i got; [ -z "$v" ] || [ "$v" = "$before" ] && return 0; for i in $(seq "$((tries * 2))"); do got=$(curl -s -m 8 "$url/api/tried" || true); case "$got" in "{\"v\":\"$v\",\"ok\":true}") return 0;; "{\"v\":\"$v\",\"ok\":false}") return 1;; esac; sleep "$pause"; done; return 1; }
if well && tries_it "$(running)"; then
  case "$(curl -s -m 10 "$url/api/me" || true)" in *'"ready":true'*) echo "Live at $url";; *) echo "::warning::Live at $url, but nobody can sign in. Add OWNER_KEY with at least 12 characters, then run this again.";; esac
  exit 0
fi
if [ -z "$before" ]; then echo "::error::It's live but doesn't answer well, and there's no version before it to go back to."; exit 1; fi
npx wrangler rollback "$before" -y -m "The new version didn't answer well" || { echo "::error::The new version doesn't answer well, and going back failed. In Cloudflare: Workers, fella, Deployments, Rollback."; exit 1; }
if well; then echo "::error::The new version didn't answer well, so the one before is live again."; else echo "::error::I put the version before back, but Fella still doesn't answer well. The cause may be outside the code."; fi
exit 1
