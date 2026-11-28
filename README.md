# Jeopardy

A browser-based trivia game for friends: write your own clues, put the board on a big screen, and let everyone buzz in from their phones. With **Disappear on buzz** enabled, the clue disappears from player and presenter views as soon as the winning buzz reaches them. The host keeps the clue and answer.

## Features

- Editable categories and questions, with a 25-clue starter board and a draft saved in the browser.
- Optional pictures on any question or answer, shrunk in the browser before upload. Animated images become still.
- **Save board file** / **Open board file** to back up a board or move it. Browser drafts are tied to the address you open, so they do not follow you to a new Wi-Fi address.
- One to six categories, five clues each; up to 30 individual players.
- Room codes, room-specific QR invites, and a separate presentation screen.
- **Rejoining:** a phone that closes the tab or scans the room code again gets its name and score back in the same browser. For a different phone or browser, the host can tap **Let back in** for a single-use QR.
- **Removing players:** the host can remove a player from their score card, or from **Players** in a team game.
- **Answer timer:** optional, under Game rules. It counts down after each buzz and shows **Time’s up** at zero. The host still judges the answer.
- **Teams:** optional, 2–6 teams under Game rules. Players pick a team when they join and keep their own buzzers. The team holds the score, and a wrong answer locks out the whole team unless **Allow rebuzz** is on. The host can move players from **Players**.
- The host's browser remembers the latest room, so **Resume hosting** works after closing the tab.
- **Buzz-in sound:** the TV or host computer buzzes when someone rings in. Click **Turn on sound** once if the browser has it blocked.
- **Host from phone:** a single-use QR moves host controls to your phone and turns the computer into the TV screen.
- Buzzers open as soon as the host picks a clue (or, with **Open buzzers manually** on, after the host presses **Open buzzers**); first accepted buzz gets control.
- Solved tiles show who answered correctly, and the host can add or take away $100 per click for any player.
- Correct/wrong scoring, wrong-answer lockout, and reopening for remaining players. With **Allow rebuzz** on, a wrong answer costs points but does not lock the player out.
- Server-side host authorization and atomic room revision updates to resolve competing buzzes.
- Hidden clues and unrevealed answers are omitted from player responses.

## Run on the same Wi-Fi

Requires Node.js 22.13+ and npm. Internet access is needed for dependency installation and the initial build tooling; the local game server and database run on your laptop.

```sh
npm ci
npm run lan
```

The command builds the app, applies local database migrations, starts the server on port 4173, and prints local network URLs.

1. Open the printed **Wi-Fi address** on the host laptop, for example `http://192.168.1.50:4173`. Do not open `localhost` when creating a room for phones: the QR code uses the address in your browser.
2. Create or edit a board, then click **Host this game**.
3. Friends connect to the same Wi-Fi and scan the room QR code. They enter a name to join.
4. Click **Open big screen** for the TV/projector. Keep the host tab private because it shows answers.
5. Select a clue and read it (the answer appears on the host screen only). If **Open buzzers manually** is on, click **Open buzzers**. Judge the winning player's answer.

Keep the laptop awake and the terminal running. Allow the local server through your OS firewall if asked. Some guest, campus, and hotel networks isolate clients; use a normal home network or a hosted deployment in that case. The command prints all external IPv4 interfaces: choose the Wi-Fi interface, not a VPN or virtual adapter. `PORT=5000 npm run lan` selects another port on macOS/Linux.

Local-network HTTP is intended for a trusted Wi-Fi network. Do not forward this development server through your router to the internet. Hosted deployments use HTTPS. Fonts are fetched from Google Fonts when available; system fonts are the fallback.

## Hosted play

The current implementation targets **Cloudflare Workers + D1**, using React and Vinext. The same frontend and API run locally through Wrangler. A hosted deployment means players can join over Wi-Fi or cellular, and the host laptop is only a browser.

The public repository is independent of the owner's private Sites deployment. Its `.openai/hosting.json` declares the DB binding but contains no owner-specific Site ID. Public source does not make that private website public.

For Sites deployment, register your own Site and assign its ID in `.openai/hosting.json`; use the Sites build/publication workflow to provision D1 and apply the committed migrations. An independent Cloudflare deployment requires configuring your own Worker, D1 database ID and migrations. This repository does not include cloud credentials or provision a Cloudflare account for you.

Vercel would require adapting the Cloudflare-specific API database binding and build/deployment setup. It is not a one-click Vercel project in its current form.

## Development and checks

```sh
npm run typecheck
npm run build
npm run lan
# In another terminal, with the local server running:
npm run test:game
```

`TEST_URL=http://127.0.0.1:5000 npm run test:game` changes the test target. Tests create disposable rooms in that target's database; use a local test instance.

The integration test covers joining, host authorization, early-buzz rejection, simultaneous buzzes, hidden payloads, wrong-answer lockout/reopening, scoring, completed clues, game completion, and the optional clue-visibility setting.

## Architecture and current limits

- `app/page.tsx`: board editor, host screen, player buzzer, presentation screen, and QR invites.
- `app/api/game/route.ts`: room API and game-state transitions.
- `db/schema.ts` and `drizzle/`: D1 room storage and schema migration.
- `scripts/lan.mjs`: local-network launcher.
- `scripts/test-game.mjs`: multiplayer integration checks.

Clients poll every 300 ms plus network/request time. This is a casual game-night implementation, not tournament-grade timing: server arrival order decides the winner, and network latency affects the result. A next iteration can use persistent connections for faster broadcast updates.

Drafts are stored in browser localStorage. Host/player credentials are stored in sessionStorage and survive reloads in the same tab; losing the tab's session can lose host access. Rooms are stored in D1; automatic expiry and cleanup are not yet implemented. The app has no per-IP rate limiting, so add abuse protection before operating it as an unrestricted public service. Daily Doubles, Final Jeopardy, teams, media clues, and manual score correction are not implemented yet.

Jeopardy-style fan project; not affiliated with the television show. Bundled starter dependencies and helpers retain their respective licenses.
