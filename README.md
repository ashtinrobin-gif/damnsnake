# DamnSnakes

Live multiplayer snake arena. Free to play. Sign in with Google, pick a unique username, and link a Solana wallet by signing a free message (no transaction, no fees). The game then unlocks.

Upload all files to one GitHub repo and deploy it on a Node host (Render's free plan works).
Build command: npm install   |   Start command: npm start   |   Node 20.6 or newer

Settings (see env-example.txt): SESSION_SECRET, DATABASE_URL (free Neon Postgres), GOOGLE_CLIENT_ID. Optional: BOT_COUNT, MAX_PLAYERS.

- The server runs the whole arena (game-server.js); browsers only send steering and boost and draw what the server reports.
- Usernames are unique and permanent. Each wallet can link to one account.
- Free hosts have little CPU and sleep when idle. Expect smooth play for a small crowd (about 10 to 30 players).
