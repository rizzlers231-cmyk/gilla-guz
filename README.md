# GILLAGUNZ

Browser multiplayer: one player is the gilla, everyone else is a human with a sniper.
Three.js client, Node + WebSocket server. Needs 2+ players to start a round.

## Run locally
    npm install
    npm start          # http://localhost:3000

## Deploy on Render
1. Push this folder to a GitHub repo.
2. Render dashboard: New > Blueprint (it reads `render.yaml`), or New > Web Service with
   build command `npm install --omit=dev` and start command `npm start`.
3. Share the `https://<name>.onrender.com` link. WebSockets run over wss automatically.
Note: the free plan sleeps after idle time, so the first visit can take ~30s to wake.

## Your models (cleaned up and compressed)
Put your own files in `assets/raw/` named `lab.glb`, `gilla.glb`, `human.glb` (optional), `ksr28.glb`, then:

    npm install && npm run assets

That removes duplicate and unused data, merges meshes, compresses geometry (meshopt) and caps textures at 1024px webp,
writing the results to `public/assets/models/`. Any model that is missing falls back to a simple placeholder.
If a model faces the wrong way, flip `GLB_FACES_PLUS_Z` in `public/game.js`. The lab model is scaled to fit in `game.js`
(search for `fit(labM`); the lab has no collision yet, only the arena edge.

## Water and gore
A swimmable pool is carved into the placeholder lab (`POOL` in `public/game.js`): walk in, Space to swim up, Space at the surface to hop out.
Dead players tumble away from the killer and can be shoved by walking into them (simulated on each client; the model falls as one body, since a real limb-by-limb ragdoll needs a rigged model).
Gore is client-side: blood bursts on hits, gibs, corpses and blood pools on kills. Players can turn it off with the "Show gore" checkbox in the menu.

## Tuning
Health, damage, cooldowns, round time and player cap are in the `C` object at the top of `server.js`.

## Known limits
Single lobby; the server checks hits and rate limits but trusts client positions (fine for friends, not for strangers);
no walls in server-side hit checks; the pool only exists in the placeholder lab (tell the game where the water goes in your real lab model).
