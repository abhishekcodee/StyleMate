# STYLEMATE AI

Discover Your Style. Dress With Confidence.

An AI fashion stylist: color analysis from a photo, outfits for an occasion, a digital wardrobe, virtual try-on, a chat assistant, shopping and an admin panel.

| Folder | What it is |
| --- | --- |
| `frontend/` | Next.js, TypeScript, Tailwind, Framer Motion |
| `backend/` | FastAPI, SQLAlchemy, Alembic migrations, tests |
| `tools/` | PostgreSQL for local development, no system install needed |
| `render.yaml` | Render setup for the API |

The browser only talks to the Next.js site, which forwards `/api/*` to FastAPI. That keeps the login cookie first-party and all keys on the server.

## Run it locally

You need Python and Node. This was built and tested on Python 3.15 and Node 26. Commands are for PowerShell.

**First time only**

```powershell
cd C:\swagStyle\tools; npm install
cd C:\swagStyle\backend; python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
Copy-Item .env.example .env
.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(48))"
cd C:\swagStyle\frontend; npm install
Copy-Item .env.example .env.local
```

Put the printed random value in `backend\.env` as `JWT_SECRET`.

**Every time, in three terminals**

```powershell
cd C:\swagStyle\tools; npm run db
```

```powershell
cd C:\swagStyle\backend; .venv\Scripts\python -m uvicorn app.main:app --port 8000
```

```powershell
cd C:\swagStyle\frontend; npm run dev
```

With the database running for the first time, and after pulling new migrations, also run:

```powershell
cd C:\swagStyle\backend; .venv\Scripts\python -m alembic upgrade head; .venv\Scripts\python -m app.cli seed
```

Open http://localhost:3000. API docs are at http://localhost:8000/api/docs.

**Make yourself an admin.** Register on the site, then run this and open `/admin`:

```powershell
cd C:\swagStyle\backend; .venv\Scripts\python -m app.cli make-admin you@example.com
```

## Connect the services

Everything goes in `backend/.env` (or the Render dashboard). Restart the API afterwards. Without a key, that feature says it isn't connected. Nothing is faked. `/admin/system` shows what is set.

| Service | Variables | Turns on | Without it |
| --- | --- | --- | --- |
| [Claude](https://platform.claude.com) | `ANTHROPIC_API_KEY` | Photo analysis, AI outfits, clothes tagging, assistant, style report | Color-rule outfit matching from the wardrobe still works |
| [fal.ai](https://fal.ai) | `FAL_KEY` | Virtual try-on, outfit pictures | Setup screen on the try-on page |
| [Cloudinary](https://cloudinary.com) | `STORAGE_BACKEND=cloudinary`, `CLOUDINARY_*` | Private image storage | Local folder in development. Required in production |
| [Razorpay](https://razorpay.com) | `RAZORPAY_*` | Paid plans | Plans are shown but can't be bought |
| SMTP | `SMTP_*`, `EMAIL_FROM` | Password reset emails | In development the link prints in the API terminal. In production no email is sent |

On your own machine you can skip the Claude API key: run `ant auth login` with the Anthropic CLI and set `ANTHROPIC_USE_PROFILE=true`. If Claude Code warns that its own login is expiring, run `/login` there first.

The model is `claude-opus-5-5`. If it declines a request, Anthropic's server-side fallback may answer with another Claude model.

**Razorpay**: add a webhook to `https://YOUR-SITE/api/billing/webhook` with the same secret as `RAZORPAY_WEBHOOK_SECRET`, for the `payment.captured` event. Start with test keys. A plan starts only after the server has verified the payment. Payments cover 30 days and don't renew by themselves.

## My Wardrobe

`/app/wardrobe` holds every piece a member uploads, in 15 categories, until they delete it. Five tabs:

| Tab | What it does | Without AI (every plan) | With AI (plans with `wardrobe_ai`) |
| --- | --- | --- | --- |
| My clothes | Add (upload or camera), edit, delete, search, filter by category and color, sort | Manual details | Claude fills in category, type, main and other visible colors; the member checks them before saving |
| Analyse wardrobe | Counts, colors, styles, possible combinations, most versatile pieces, missing essentials | Counted from the records | Adds a written read of style, colors, versatile and hard-to-pair pieces |
| Outfit combinations | Complete looks from owned items only, with a match score | Color and style rules | Claude chooses; any reference to an item that doesn't exist is dropped |
| Match a photo | Compares a reference photo with the wardrobe, by slot, plus the closest complete looks | The photo's main colors | Claude reads the garment or outfit |
| Saved outfits | Wardrobe looks the member saved | | |

- **Only owned items.** Looks are stored as real wardrobe rows, linked in `outfit_items`. Missing pieces are listed separately as suggestions to buy, never in a look.
- **Match score** (0 to 100) is calculated by the app the same way for rules and AI looks: color harmony 45, style consistency 25, completeness 20, accessory coordination 10. Each look shows the breakdown.
- **Deleting an item** removes only that item and its photo. Saved looks that used it say "No longer in your wardrobe", and no new look can use it.
- **Regenerating** skips combinations already suggested while there are new ones. "Try another combination" adds one more to the same set.
- Reference photos for matching are not stored; only what was read from them is.
- Wardrobe photos are not subject to photo retention. In production they need Cloudinary, as Render's free disk is wiped on every deploy.

## Products

The shop is empty until you add real listings under `/admin/products`, one by one, by CSV, or from an affiliate feed (`PRODUCT_FEED_URL`).

- Required columns: `external_id,name,brand,category,price,image_url,product_url`
- Optional: `description,gender,style,color_name,color_hex,sizes` (separate sizes with `|`)
- Categories use the codes on `/admin/categories`. Links must start with `https`.

## Deploy for free

1. **GitHub.** Push this folder to a repository. `.gitignore` already leaves out keys, images and the local database.
2. **Neon** (database). Create a project in the Singapore region and copy its connection string.
3. **Cloudinary** (private photos). Copy the cloud name, API key and API secret.
4. **Render** (API). New > Blueprint, pick the repository. It reads `render.yaml` and asks for `DATABASE_URL`, the Cloudinary values and `FRONTEND_URL`, which is your final site address without a trailing slash.
5. **Vercel** (website). Import the repository with **Root Directory** `frontend`. Add `API_URL` = the Render address, such as `https://stylemate-api.onrender.com`. It is read during the build, so redeploy after changing it.
6. **Admin.** Register on the live site. Then, in your own PowerShell window, with the Neon connection string:

```powershell
cd C:\swagStyle\backend; $env:DATABASE_URL = "PASTE_NEON_STRING"; .venv\Scripts\python -m app.cli make-admin you@example.com; Remove-Item Env:DATABASE_URL
```

### Limits of the free plans

- **The API sleeps after 15 minutes without visitors.** The next visit waits about a minute.
- **Expired photos are deleted while the API is awake**, on start and then every hour. If nobody visits, deletion waits for the next visit. For exact timing, run `python -m app.cli purge` daily on a paid cron job.
- **Email must use port 2525.** Render's free plan blocks 25, 465 and 587. Pick an email service that offers 2525 and set `SMTP_PORT=2525`.
- **Vercel's free plan is for personal, non-commercial use.** Move to a paid plan before charging customers.

### After the first deploy

- **Check `TRUSTED_PROXY_HOPS`.** It tells the API which address in `X-Forwarded-For` is the visitor, for rate limits. `2` assumes Vercel and one Render proxy; confirm it against a real request's header. If it is too low, all visitors share one limit.
- **Several API instances?** Set `RATE_LIMIT_STORAGE` to a Redis address and add `redis` to `requirements.txt`.
- **Vercel stops forwarded requests after 120 seconds.** Claude calls are capped at 110 for that reason.
- **Have a lawyer review** `/privacy` and `/terms`, and add your business and contact details.

## Privacy

- Each analysis and try-on asks for consent first, and the consent is recorded.
- Images have no public address. The API checks the owner on every request.
- Location and camera data are removed on upload.
- Photos are deleted after 90 days by default. People can pick 7 days to 1 year, delete any photo, download their data, or delete the account in Settings.
- Passwords are stored as Argon2 hashes.

## Checks

```powershell
cd C:\swagStyle\backend; .venv\Scripts\python -m pytest -q
```

```powershell
cd C:\swagStyle\frontend; npm run build; npx tsc --noEmit; npx eslint src
```

The backend tests need the local database running. They use their own database, `stylemate_test`, and fake provider replies, so they cost nothing.
