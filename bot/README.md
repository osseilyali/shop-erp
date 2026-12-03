# Shop ERP voice assistant (Telegram)

The owner sends a voice note (Lebanese Arabic, French words welcome) or a typed message to a private Telegram bot and gets answers from the shop's records: sales and profit for any day or period, best sellers, expenses, stock of a product (with goods kept for customers), low stock, what a customer owes and his unpaid invoices, all debtors, what the shop owes suppliers, money in each account, goods waiting for delivery and the latest sales.

It can also **record** by voice: a sale (with credit, partial payment, discount, deliver later, new customer, special orders), an expense, a customer payment, a delivery of goods waiting, a **purchase** (market or import, GNF or foreign currency with its rate, extra costs shared into the landed cost, paid in full / part / on credit from any account including dollars, new supplier, in transit or received), a **supplier payment** (old debts first, then unpaid purchases oldest first, or the purchase he names; dollars converted at the rate), a **transfer** between accounts (with fee, and changing dollars ↔ francs), an import **arriving** (in transit → received) and the **dollar rate** of the day. All are written exactly as the app writes them; undo voids them (a purchase is deleted, an arrival goes back to in transit, a rate goes back to the previous one). Nothing is saved until the owner taps ✅ on a confirmation card; before that, a follow-up voice note or message can change the card ("make it 4 million", "she paid 2") or drop it ("cancel") — the AI is shown the waiting card (pointer `botdrafts/open_<uid>`), a corrected card replaces the old one, which loses its buttons; a saved record can be undone for 30 minutes (it is voided, as in the app). Drafts wait in the `botdrafts` collection (not synced by the app). Products and customers are found forgivingly (`match.js`: spelling mistakes, plurals, Arabic/French words, Arabic written with or without shadda and vowels, "ال" and dual/plural endings, titles like Madame, brand only); when nothing has every word, the closest products come as buttons; when several fit, the bot shows them as buttons, and phrases of his own ("frigo kbir") are remembered in `config/bot.aliases` — generic words and shared first names never are. Invoices recorded by voice get their own letter (stored in `config/bot.series`, usually `V`) so their numbers never clash with the phones', and they show as "<name> (by voice)" in the app.

Replies speak Arabic but write names in Latin letters and numbers as digits. In Arabic messages every number gets an invisible left-to-right mark and no-break spaces between digit groups (`rtlSafe` in `answers.js`), otherwise Telegram's right-to-left layout shows 6 775 000 as 000 775 6.

## How it works

Telegram → Cloudflare Worker (`worker.js`) → OpenAI turns the voice note into text and Claude picks the question (`claude.js`; the same pipeline as Deftere; Google Gemini in `gemini.js` is an alternative) → the worker reads the shop's Firestore records (`firestore.js`), computes the answer with the same code as the app (`../core.js`) and replies (`answers.js`). The AI never produces numbers; it only chooses which question, product, customer or period.

Access: one person at a time sends `/start <PAIR_CODE>` once; their Telegram id is saved in Firestore `config/bot.users`. Everyone else gets a locked message. To remove someone, delete their entry there (or change PAIR_CODE and remove all).

Cost: Telegram and Cloudflare Workers (free plan) cost nothing. OpenAI (transcription) and Claude (Haiku) are paid per use from prepaid credit: a fraction of a cent per voice note. Neither uses API requests to train its models. Gemini's free tier is not available from Europe, which is why Claude + OpenAI is the default.

## Setup (once)

1. **Telegram bot:** in Telegram open @BotFather → `/newbot` → choose a name and a username ending in `bot` → copy the token.
2. **Firebase key for the bot:** Firebase console → ⚙ Project settings → Service accounts → Generate new private key. A JSON file downloads. It gives full access to the database: never share it or put it in GitHub.
3. **AI keys:** a new key in the Anthropic console (console.anthropic.com → API keys) and one in OpenAI (platform.openai.com → API keys), named e.g. `osseily-bot`. They use the same prepaid credit as Deftere.
4. **Cloudflare:** free account at dash.cloudflare.com → Workers & Pages → Create → Import a repository → connect GitHub → this repository → name `shop-erp-bot`, root directory `bot` → Deploy.
5. **Secrets:** the worker → Settings → Variables and Secrets → add each as type *Secret*: `TELEGRAM_TOKEN`, `WEBHOOK_SECRET` (random letters/digits, `-` and `_` allowed), `PAIR_CODE`, `FIREBASE_SERVICE_ACCOUNT` (paste the whole JSON file content), `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`. Optional: `CLAUDE_MODEL` (default `claude-haiku-5-5`), `OPENAI_TRANSCRIBE_MODEL` (default `gpt-transcribe`), `AI_PROVIDER=gemini` with `GEMINI_API_KEY` to use Google instead, `ALLOWED_USERS` (Telegram ids, comma-separated). Deploy again after adding them.
6. **Connect:** open `https://shop-erp-bot.<your-subdomain>.workers.dev/setup?key=<WEBHOOK_SECRET>`. Every line should say ok.
7. **Access:** the owner opens the bot in Telegram and sends `/start <PAIR_CODE>`.

Every push to this folder (or to `core.js`) redeploys the bot automatically.
