# Handoff prompt (paste into ChatGPT / Codex)

```
You are continuing development of "Rocket Engineer", a space strategy game.
Repository: github.com/korcanpak-maker/DILARA-PAK, branch `ccr-9550918d-udpsus`, folder `rocket-engineer/`.
Clone it, `cd rocket-engineer`, Node 20+ (no npm dependencies).

READ FIRST: docs/STRATEJI_MIMARI.md (architecture), src/engine/*.js, server/*.js, client/js/*.js.

What already works (do NOT rewrite, integrate and extend):
- Deterministic engine in src/engine (seeded RNG in state.rng; never use Math.random/Date in the engine).
  Commands go through applyCommand(D, state, fid, {type, payload}) in src/engine/commands.js and return
  {ok:true,...} or {ok:false, error:'err.key', params}. Tick order is in src/engine/sim.js. viewFor() in view.js
  builds the fog-of-war player view.
- Modules: galaxy, economy, bases, research, market (dynamic prices, barter), fleets (moves, fuel, launch windows,
  cargo with launch/landing propellant, transfer routes, pirate risk, redirects), combat, warfare, diplomacy,
  espionage + reverse engineering, ai, events/missions, online/{clans,p2p,pvp,seasons}.
- Server: server/server.js + server/world.js (journal + snapshot persistence, replay, catch-up, rate limit,
  idempotent cmdId, SSE). Run: `npm start` → http://localhost:8080 (env PORT, TICK_MS, DATA_DIR, ADMIN_TOKEN).
- Client: client/index.html + client/js/{app,clients,map,i18n}.js. Single-player runs the engine in the browser.
  All text comes from locales/en.json (731 keys). Images are optional: client/assets/... (see docs/GORSEL_PROMPTLARI.md).
- `node tools/e2e.js` runs the full scenario explore→base→mining→production→fleet→trade/transfer→combat→save/load and passes.

YOUR TASKS (in this order, commit after each):
1. tests/ with node:test (`npm test` = `node --test tests/`). Cover at least:
   data validation (src/engine/data.js), galaxy determinism (same seed → same JSON), economy chain & storage cap,
   bases build/cancel refunds, launch physics (Terra launch Δv ≈ 9.4 km/s, Luna ≈ 1.95), fleets move/fuel/redirect,
   market (buying raises price, sell-then-buy loses money = no arbitrage loop), combat determinism,
   diplomacy treaty + betrayal, espionage/reverse engineering, p2p escrow (no double spend, cancel refunds,
   auction outbid refund), pvp protection, clan permissions, save/load round trip, journal replay gives the
   identical state (server/world.js with a temp dir), and a server integration test (start server on port 0 via
   startServer({port:0, tickMs:0, quiet:true, dataDir}), register, command, idempotent cmdId, 401 without token).
   Also a test that every 'err.*', 'note.*', 'event.*' string literal in src/ and every t('ui.*') in client/js exists in locales/en.json.
2. tools/validate-data.js (`npm run validate`): load data with src/node/loadData.js, print errors, exit 1 on failure.
3. rocket-engineer/README.md: how to run single player / server, architecture, assumptions, known limitations, next steps.
4. Fix anything the tests reveal. Keep the code style: small pure functions, error keys not text, no new dependencies.
5. Run `npm test`, `npm run validate`, `npm run e2e` – all must pass before you finish.
Do not touch the repository root index.html. Write commit messages in English.
```
