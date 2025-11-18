Telegram bot for Apple M-Hack

Setup
1. Create a bot with BotFather on Telegram and get the `BOT_TOKEN`.
2. Copy `.env.example` to `.env` and set `BOT_TOKEN=your_token_here`.
3. Install dependencies and run:

```bash
cd telegram-bot
npm install
npm start
```

Usage
- Send `/start` or press Start, follow the prompts to enter ID and the password `2%TX-Pg6D-HN`.
- After authentication press "بدء الجولة" to run 10 rounds. Each round shows an apple emoji and a random number 1-5.

Admin
- Set your admin Telegram numeric ID in `.env` as `ADMIN_ID=your_id` (the bot will use this to allow admin-only commands).
- Admin commands (in-memory, not persisted): send `/admin` to open admin menu. Available actions:
	- `قائمة المستخدمين` — show known users currently in memory
	- `بث رسالة` — send a broadcast to all known users (memory only)
	- `الرد لمستخدم` — reply to a specific user by id
	- `تعيين/مسح قناة إجبارية` — set or clear an in-memory FORCE_CHANNEL value

Notes
- This is a simple in-memory session bot (session resets if process restarts). For production use, add a persistent session store and deploy to a server.
