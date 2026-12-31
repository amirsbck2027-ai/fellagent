#!/usr/bin/env bash
# Asks Fella from outside whether he is well. Opens one issue when he isn't, and closes it when he is again.
# The repository is public, so it never says anything about sites or clients. PAUSE is only for the test.
set -u
url=$(node -p "require('fs').readFileSync('wrangler.jsonc','utf8').match(/\"APP_URL\": \"([^\"]+)\"/)[1]")
ok=0; for i in 1 2 3; do [ "$i" -gt 1 ] && sleep "${PAUSE:-20}"; [ "$(curl -s -m 15 "$url/api/up" || true)" = '{"ok":true}' ] && { ok=1; break; }; done
open=$(gh api "repos/$REPO/issues?labels=fella-down&state=open&per_page=1") || { echo "GitHub didn't answer"; exit 1; }
n=$(echo "$open" | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8"))[0]?.number ?? ""')
if [ "$ok" = 1 ]; then
  echo "He's well"; [ -z "$n" ] && exit 0
  mins=$(echo "$open" | node -p 'Math.max(1,Math.round((Date.now()-Date.parse(JSON.parse(require("fs").readFileSync(0,"utf8"))[0].created_at))/60000))')
  gh api "repos/$REPO/issues/$n/comments" -f body="Fella answers again, after about $mins minutes." > /dev/null && gh api -X PATCH "repos/$REPO/issues/$n" -f state=closed > /dev/null; exit
fi
if [ -z "$n" ]; then
  body="@$OWNER Fella isn't answering, since about $(TZ=Asia/Singapore date '+%-d %B, %H:%M') Singapore time. Until he's back he can't check any site or alert you.

To go back to the version before: Cloudflare, Workers, fella, Deployments, Rollback. It keeps all your data.

This closes by itself when he answers again."
  gh api "repos/$REPO/issues" -f title="Fella isn't answering" -f body="$body" -f "labels[]=fella-down" > /dev/null || exit 1
fi
echo "He isn't answering"; exit 1
