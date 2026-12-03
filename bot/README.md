# Shop ERP voice assistant (Telegram)

The owner sends a voice note (Lebanese Arabic, French words welcome) or a typed message to a private Telegram bot and gets answers from the shop's records: sales and profit for any day or period, best sellers, expenses, stock of a product (with goods kept for customers), low stock, what a customer owes and his unpaid invoices, all debtors, what the shop owes suppliers, money in each account, goods waiting for delivery and the latest sales.

Step 1 only answers questions. Recording sales, expenses and payments by voice comes next.

## How it works

Telegram → Cloudflare Worker (`worker.js`) → Gemini listens to the voice note and picks the question (`gemini.js`) → the worker reads the shop's Firestore records (`firestore.js`), computes the answer with the same code as the app (`../core.js`) and replies (`answers.js`). The AI never produces numbers; it only chooses which question, product, customer or period.

Access: one person at a time sends `/start <PAIR_CODE>` once; their Telegram id is saved in Firestore `config/bot.users`. Everyone else gets a locked message. To remove someone, delete their entry there (or change PAIR_CODE and remove all).

Cost: Telegram, Cloudflare Workers (free plan) and the Gemini free tier cost nothing. On Gemini's free tier Google may use the requests to improve its products; turning on billing for the Gemini key stops that and costs a few cents a month at one shop's volume.

## Setup (once)

1. **Telegram bot:** in Telegram open @BotFather → `/newbot` → choose a name and a username ending in `bot` → copy the token.
2. **Firebase key for the bot:** Firebase console → ⚙ Project settings → Service accounts → Generate new private key. A JSON file downloads. It gives full access to the database: never share it or put it in GitHub.
3. **Gemini key:** aistudio.google.com → Get API key → Create API key (pick the shop's Firebase project).
4. **Cloudflare:** free account at dash.cloudflare.com → Workers & Pages → Create → Import a repository → connect GitHub → this repository → name `shop-erp-bot`, root directory `bot` → Deploy.
5. **Secrets:** the worker → Settings → Variables and Secrets → add each as type *Secret*: `TELEGRAM_TOKEN`, `WEBHOOK_SECRET` (random letters/digits, `-` and `_` allowed), `PAIR_CODE`, `FIREBASE_SERVICE_ACCOUNT` (paste the whole JSON file content), `GEMINI_API_KEY`. Optional: `GEMINI_MODEL` (default `gemini-3.5-flash`), `ALLOWED_USERS` (Telegram ids, comma-separated). Deploy again after adding them.
6. **Connect:** open `https://shop-erp-bot.<your-subdomain>.workers.dev/setup?key=<WEBHOOK_SECRET>`. Every line should say ok.
7. **Access:** the owner opens the bot in Telegram and sends `/start <PAIR_CODE>`.

Every push to this folder (or to `core.js`) redeploys the bot automatically.
