# Fella

Looks after the websites I build. It checks each one from outside, collects errors, messages, sign-ups, forms and payments in one place, sends them to my phone, and answers questions about them.

It runs on Cloudflare: one Worker, one D1 database, one Durable Object for the browser and files, and one timer that fires every minute. Every push to the default branch is tested and goes live by itself. Other branches are tested too, but the job that has the keys never runs for them. After going live he is asked at `/api/up` for up to two minutes, and if he doesn't answer well the version before comes back by itself.

## Keys

In GitHub: **Settings > Secrets and variables > Actions > New repository secret**. Then **Actions > Deploy > Run workflow**.

| Name | What it does | Needed |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Lets GitHub put the app live. [This link fills in the form](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%5D&accountId=%2A&zoneId=all&name=Fella): Workers Scripts Edit, D1 Edit, Account Settings Read | Yes |
| `OWNER_KEY` | Signs me in. Make one up, 12 characters or more | Yes |
| `DEEPSEEK_API_KEY` | Explains errors and answers harder questions | For the AI |
| `VERCEL_TOKEN` | Sees failed versions, and can go back to the one before | Optional |
| `CODE_TOKEN` | Reads a site's code and suggests changes. A GitHub fine-grained token for only the repositories he may touch, with Contents and Pull requests set to Read and write | Optional |
| `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM`, `CALL_TO` | A paid phone line, instead of the free Telegram calls below. The first three come from twilio.com, the last is my number, such as +6591234567 | Optional |
| `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` | The Telegram app that rings me. Typing them once in the app does the same | Optional |
| `KERNEL_API_KEY` | The longer browser. Pasting it in **Settings > His browser** does the same | Optional |
| `CLAUDE_UP_URL`, `CLAUDE_UP_TOKEN` | Start the task that builds new things into Fella himself. See "Teaching Fella something new" | Optional |

Notification keys, sign-in sessions and each site's keys are made by the app.

## The waitlist

Visitors who aren't signed in see a waitlist on the front page, and `/join` always opens it. Names, emails and websites are kept in the database, shown only to the owner under Clients, Leads, and never given to the AI. Joining gives nobody access: the app still has one owner.

## Connecting a site

Each site's Connection page lists what is linked: uptime, errors and activity, code, and new versions. New versions come from Vercel, or from a deploy workflow on GitHub.

Fella looks after his own app by himself: add its address, and page errors and server faults show up like any other site's.

Add its address in the app and checks start straight away. The site's **Connect** page then has the code for:

- **Website**: one script tag. Errors report themselves, and a form with `data-fella="message"` sends its messages.
- **Supabase**: `connectors/supabase.sql`. Counts new rows once a minute, and sends only the counts.
- **Server**: `connectors/server.js`, for code that can keep a secret.

Turn on **Holds personal details** for a site with private data. Fella then keeps only the type, a count, the time and a link, and nothing from that site goes to the AI.

## What Fella may do on a site

He opens sites in his own browser on Cloudflare, and I can watch or take over in Ask.

- **Looking is free, changing is not.** While he looks around, his browser refuses anything that would send, save or delete. A change is shown as exact steps, and runs only after I tap Yes.
- **Logins** are kept per site and per role, encrypted with a key made from `OWNER_KEY`, typed only into that site, and never sent to the AI. Changing `OWNER_KEY` means typing them in again.
- **Sites that hold personal details**: once he is signed in, the AI can't see the page. The exception is a login marked as unable to see real people.
- **Code** goes to a separate branch first. A second Yes puts it live. He can't touch keys, `.env` files or `.github/`.
- **Settings > Open and change my sites** turns all of it off.

No setup makes this risk-free. Give him accounts with only the access he needs, and use test accounts where you can.

Cloudflare's browser is free for 10 minutes a day (`BROWSER_MINUTES` in `wrangler.jsonc`). With a free [Kernel](https://www.kernel.sh/pricing) account connected, ordinary sites use Kernel's browser instead, and Fella stops at 75 hours a month so it stays inside the free credit. Sites that hold personal details, and PDFs, always stay on Cloudflare's.

Pictures of the page are only made for what's on screen: live in the live view, a still in the small bar, none when it's folded away. When nobody is looking and he has nothing to do, his tabs go to sleep after a few seconds. They cost nothing and open again where they were.

## Talking to Fella

The phone button on Home and in the chat starts a call. I talk, he answers aloud, and I can cut in. He can work on a site while we talk, and the call folds away while I use the rest of the app.

When he asks for a yes, I can say it or tap it. Only a plain yes or no counts: anything longer goes to him as a new message, and talking over him makes him check. A change to a live site's code needs a second yes. This works in the app's own calls, not on the paid phone line.

Hearing and speaking use Cloudflare's free daily AI allowance, not DeepSeek. The good voice comes first, then the phone's own, so a call isn't cut off when the allowance ends. If hearing runs out, I type and he still speaks. Sound is turned into words and not stored. The words stay in the chat.

## Calls through Telegram

Fella rings from his own Telegram account, which is free. Connect it in **Settings > Alerts > I call you**: the two keys come from [my.telegram.org](https://my.telegram.org/apps), signed in with that account's number. Everything typed there is encrypted with a key made from `OWNER_KEY`. He rings five minutes after a site goes down if nobody has opened the alert, three times at most for one problem and ten times a day in all. Telegram only rings: its calls can't carry his voice from here, so he also sends a link that opens a talking call in the app. If the app is already open, he rings there first.

The Telegram app keys are kept after the account is disconnected, so another account can be connected without them. Telegram often says it sent a sign-in code to an app like this and never delivers it, so the way in is a picture: open `/scan` on any second screen, type the short code from the app, and scan it with the account that rings. The code lasts 20 minutes, and any other account that scans is signed out at once. The owner can also ring that account on Telegram and hang up: once a minute Fella looks for a missed call and answers with a link and a notification to talk. Keep them out of the code: anyone holding them can act as this app.

## Clients

- **Requests**: each client has one private link, on their page in the app. They tap the place on a picture of their site, say what they want and add a photo. The link opens only that client's sites, and **Make new links** ends the old one.
- **Bills** carry a PayNow code for the number in **Settings > Getting paid**, with the amount and bill number filled in. PayNow doesn't tell Fella when money arrives, so bills are marked paid by hand. Bills and reminders are only ever written, never sent by themselves.
- **Visitors** are counted without cookies. Nothing that identifies a person is kept.
- **Pictures**: after an update and once a night, Fella takes a picture of each public front page and says so if something disappeared.
- **Form test**: off to begin with. Every night at 3 it sends one marked test through each contact form with `data-fella="message"`. Sites that hold personal details are always left out.

## What the AI costs

Plain code does all the watching. DeepSeek is used once for each new kind of error and for questions that the records can't answer directly. There's a daily limit in Settings, US$0.10 to begin with, and the app stops there.

## Who watches Fella

`/api/up` says only yes or no: the database answers and the timer ran in the last 4 minutes. `.github/workflows/watch.yml` asks it every 5 minutes or so and opens an issue labelled `fella-down` that names me. GitHub switches schedules off after 60 days without a change to the code, and Fella tells me when that happens. These runs are free while the repository is public. If it ever becomes private they use up the free minutes.

A free UptimeRobot monitor is the faster second one. Its address is under **How I reach you**. When Fella doesn't answer, the app opens `/down`, a page saved on the phone that checks the sites by itself and shows how to go back a version.

## Jobs, one purse, and which brain

- **Jobs** (`worker/jobs.ts`) are work Fella does by himself, cut into parts of about a minute. Every part is saved, so a restart loses a minute. A part that fails twice is left out. A new kind of job is one object in `KINDS`.
- **The purse** (`worker/locked/purse.ts`): before every question to the AI, the most it could cost is set aside in `ledger`, in one statement. If that doesn't fit in the day's limit, the question isn't asked. Work he does alone may use 70% of the day. Builds with Claude Code are counted too, two a day at first.
- **Which brain** (`worker/route.ts`): plain code first, then DeepSeek, and Claude Code only for new sites, new kinds of app, and fixes that failed twice. Heavy work waits until 6 pm in Singapore, when DeepSeek costs half.

## Reaching him from other apps

- **Telegram** (`worker/bot.ts`): a bot of the owner's own. Its key is locked with `OWNER_KEY`. It hears one person, paired with a six-digit code, and never answers anyone else. It can answer from records, take links, photos and voice, keep a lead, and start or stop a job. Anything that goes live, sends, pays, deletes or shows a login opens the app instead. Customers' names and words, and sites with personal details, are never mentioned there.
- **The drop box** (`worker/drops.ts`): `POST /api/drop` with the header `x-fella-key`. An iPhone Shortcut uses it. The key can only put something in, 30 an hour, and only its hash is kept. Nothing happens with a drop until the owner says what it's for.

## Fixing what breaks

`worker/heal.ts`. A new error that was met twice, on a site whose code Fella can change, is looked into without being asked: at most three a day, one at a time. He finds the cause, makes the smallest change on a branch called `fella/fix-…` (three files, 60 lines, no packages, no new addresses), and opens the live page and Vercel's copy three times each, the same way. Only then does he ask. A yes moves the live branch to exactly the commit that was shown; if the code has moved since, he tries again first. For a week he watches whether the error comes back. After two failed tries he offers one build with Claude Code, through `handOver` in `worker/build.ts`, and tries what comes back the same way. Sites with personal details are never touched.

## Learning by watching

When you take control of a page on one of your sites, Fella notes which boxes and buttons you use: their labels, never what you type. Two quiet minutes later it becomes a job he can do for you, and he shows every step and value before he starts. At night he looks for a shorter way, by looking only. The first time that way fails he goes back to the one before. If a box was renamed, or two look the same, he stops before the button and asks.

He never learns on sites with personal details, on sign-in and payment pages, or from boxes about people. If one of those turns up, the whole visit is forgotten. See, change or wipe it all under Settings, Things he's picked up.

## Ideas to swipe

At night plain code looks for a reason: a question people keep asking, a page they leave right away, a heavy photo, old news, a form nobody finishes. No reason, no idea. One AI call turns the best reasons into at most five small changes, and every word they add must already stand on the page. Each is tried in his own browser, photographed and thrown away.

Swipe right and he makes it on a copy, tries it like a fix, and asks before it goes live. Swipe left and that topic stays away for 90 days. His taste is only counting, and you can see and wipe it. One in five comes from outside it.

## Work at night, and helpers

You give him one goal before bed. He shows a plan, the most it may cost and what he won't do. Your yes covers that plan, that limit and that one night, from 11 pm to 7 am. He only looks and makes private drafts. He never contacts anyone.

He can find shops with no website from [OpenStreetMap](https://www.openstreetmap.org/copyright), through the free map server at `overpass.private.coffee`: one question a job, half an hour of waiting when it's busy, and none at all while it turns him away. Phone numbers and email addresses are left out. A shop you don't keep is forgotten after 30 days. `TAVILY_API_KEY` is optional and adds a web search. Without it he only checks what the map knows, so he says "I found none", never "they have none".

A big job can be shared among up to three helpers. Each thing has one owner at a time (`claims`), everyone reads one sheet of facts (`facts`), and plain code checks every price, hour, name and address before you see a draft. All of them share one purse.


## Snap a shop

Clients, Leads, **Snap a shop**. Take a photo of a shop front with the phone's camera. The phone draws a smaller copy, which leaves behind the hidden place and time. Cloudflare's free picture model says where people are, the phone blurs them, and only then is the photo kept. If nobody can look for faces, you're asked if anyone is in it.

One small AI question reads the name, prices and hours. They count as facts to check, never as orders. An unclear name, or two signs, means a question and never a guess. Then the free map is asked once. Your phone's place is only used if you say so, rounded to about 100 metres, and never stored.

The photo stays private and can't be put on a website. A shop you don't keep is forgotten after 30 days, and "Delete everything about this shop" takes the photo, facts, draft and lead in one go. The code is in `worker/snap.ts` and `web/snap.tsx`.

## Styles you like

Show him a site or a screenshot you like, and he learns the feel: the mood of the colours, the kind of letters, the empty space and how fast things move. He looks at a site once, at phone and laptop width, and only looks. A screenshot is measured on your phone. Only 40 by 76 dots of colour are sent, too few to read a word in. The AI gets numbers and your note, never the page.

The logo, name, photos, drawings, words, code, font files and page order stay behind. He uses free typefaces that come with Fella (`public/type`). A style is put on the shop's own idea, on a copy, and the slider goes from a hint to about the same feel.

Before you see it, plain code compares the first screen as a small grey picture, the order of the parts, the exact colours and the words. If two are close, he throws it away and starts again, twice at most. For that he keeps a tiny grey picture, the kinds of parts, and scrambled numbers for the words. Styles stay until you wipe them, or for a year without use. The code is in `worker/feel.ts`, `worker/styles.ts` and `web/styles.tsx`.

## Mini apps for shops

Five kinds, each made once and tested hard: a queue, bookings, a stamp card, orders and a waiting list. For a shop only the look, the words and the rules change, so a new one costs no AI. They run in the `fella-sites` Worker (`sites/`), away from Fella. Each shop's app is one Durable Object with its own data. It does one thing at a time, so two people can't take the same number or slot.

| Kind | Asks for | Kept |
| --- | --- | --- |
| Queue | Nothing, or a first name if you switch it on | Until midnight |
| Bookings | First name, one way to reply | 30 days after |
| Stamp card | Nothing. The card is a random number on the phone | 400 days after the last visit |
| Orders | First name, one way to reply | 90 days |
| Waiting list | First name, one way to reply | 30 days |

You try it first, as a customer and as the shop, on a private trial that ends after two hours. The same rules are also tried with 50 people at once. Only what passed can go live, and that is your own yes each time, as is changing, switching off or deleting a live one. The shop's page has a private link and a six-digit code. Five wrong tries lock it for an hour.

Fella only gets counts. The door for them (`appDoor` in `worker/apps.ts`) lets numbers through and nothing else. Names, messages and orders are never in Fella or the AI. Fella doesn't message the shop or its customers. When Fella is down the shop's app goes on with its last rules. A site that holds personal details can't have one.

Pages stay fresh over a socket that can sleep, ask every 20 seconds without one, and work without script. All sites on the account share 100,000 free requests a day, so you're told when one app passes 10,000.

Not connected yet: Cloudflare Turnstile. Until then a limit for each visitor guards the forms. To connect it, add `TURNSTILE_KEY` and `TURNSTILE_SECRET` as secrets on the `fella-sites` Worker, in Cloudflare.

## Teaching Fella something new

**Settings > Teach him something new.** The owner says what is missing, looks at a plan, and says yes. Claude Code builds it on a branch, `claude/up-<id>`, Fella checks it, and the owner looks at pictures before it goes live. One at a time, one a day, and each one counts as a build.

- It starts only from the owner's own words in the signed-in app. No tool, message, page, error or idea reaches it (`worker/locked/upgrade.ts`).
- The live Fella judges the new code with the rules he runs now (`worker/locked/judge.ts`). He compares every file, and refuses a change to `worker/locked/`, `.github/`, `public/`, `connectors/`, any settings or package file, an existing test, or anything in `worker/index.ts` that runs before signing in. He also refuses new addresses and packages, a new mention of a key, code made while running, database changes that aren't additions, and a guard that disappears.
- GitHub has to say that `test` passed on that exact version. The `pictures` job, which has no key, then takes pictures of the changed screens with made-up data, now and new.
- After the yes, exactly that version is merged. If the branch or the live code moved since, nothing goes in.
- Every release is tried in its first minute (`worker/locked/trial.ts`): signing in, one yes card and one short answer. `.github/live.sh` waits for that at `/api/tried` and puts the version before back when it goes badly.
- **Go back** puts only that upgrade's files back, in a new change. Newer work and all data stay.

It stays off until all of these are done. **Settings > What has to be in place** asks GitHub each time.

1. A rule on the live branch: changes only through a pull request that passed `test`.
2. The environment `live`, limited to the live branch, with the keys in it. Then delete the old copies under repository secrets.
3. `CODE_TOKEN` that also covers this repository, with Contents and Pull requests set to read and write, and Actions to read.
4. A second scheduled task in Claude Code called "Fella himself", with only this repository and an API trigger. The app has its words to copy. Its address and token go in `CLAUDE_UP_URL` and `CLAUDE_UP_TOKEN`.

What this can't promise: Claude Code and the owner share one GitHub account, and rules about files can't catch every clever mistake in ordinary code. The strongest lock is a required reviewer on the `live` environment, so GitHub asks before every release.

## Working on it

```sh
npm install
npm test
npm run dev      # needs a .dev.vars file with OWNER_KEY and APP_URL=http://localhost:8787
```

`worker/locked/` holds sign-in, the logins, the yes cards, the spending limit and the settings. Nothing else may write to them, and a test checks that. `worker/` is the server, `web/` is the app, and `connectors/` and `public/fella.js` go on the sites.

To undo a change, revert its commit and push. To go back at once: Cloudflare > Workers > fella > Deployments > Rollback.
