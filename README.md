# Fella

Looks after the websites I build. It checks each one from outside, collects errors, messages, sign-ups, forms and payments in one place, sends them to my phone, and answers questions about them.

It runs on Cloudflare: one Worker, one D1 database and one timer that fires every minute. Every push to the default branch is tested and goes live by itself.

## Keys

In GitHub: **Settings > Secrets and variables > Actions > New repository secret**. Then **Actions > Deploy > Run workflow**.

| Name | What it does | Needed |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Lets GitHub put the app live. [This link fills in the form](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=%2A&zoneId=all&name=Fella): Workers Scripts Edit, D1 Edit, Account Settings Read | Yes |
| `OWNER_KEY` | Signs me in. Make one up, 12 characters or more | Yes |
| `DEEPSEEK_API_KEY` | Explains errors and answers harder questions | For the AI |
| `VERCEL_TOKEN` | Sees failed versions, and can go back to the one before | Optional |

Notification keys, sign-in sessions and each site's keys are made by the app.

## Connecting a site

Add its address in the app and checks start straight away. The site's **Connect** page then has the code for:

- **Website**: one script tag. Errors report themselves, and a form with `data-fella="message"` sends its messages.
- **Supabase**: `connectors/supabase.sql`. Counts new rows once a minute, and sends only the counts.
- **Server**: `connectors/server.js`, for code that can keep a secret.

Turn on **Holds personal details** for a site with private data. Fella then keeps only the type, a count, the time and a link, and nothing from that site goes to the AI.

## What the AI costs

Plain code does all the watching. DeepSeek is used once for each new kind of error and for questions that the records can't answer directly. There's a daily limit in Settings, US$0.10 to begin with, and the app stops there.

## Working on it

```sh
npm install
npm test
npm run dev      # needs a .dev.vars file with OWNER_KEY and APP_URL=http://localhost:8787
```

`worker/` is the server, `web/` is the app, and `connectors/` and `public/fella.js` go on the sites.

To undo a change, revert its commit and push. To go back at once: Cloudflare > Workers > fella > Deployments > Rollback.
