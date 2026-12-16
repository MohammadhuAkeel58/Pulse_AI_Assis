# Deploying to Railway (WhatsApp)

Everything runs in **one Railway project** with **4 services**:

| Service | What it does | Start command | Public address? |
|---|---|---|---|
| **Postgres (pgvector)** | The database | (from the template) | No |
| **web** | Dashboard (login, inbox, leads…) | `npm run start:web` | Yes |
| **webhook** | Receives WhatsApp messages from Meta | `npm run start:webhook` | Yes |
| **worker** | Questions, AI replies, sending | `npm run start:worker` | No |

web, webhook and worker all come from the **same GitHub repository**, branch **main**.

## 1. Create the project and the database
1. Sign up at railway.com (GitHub login is easiest) and choose a plan.
2. **New Project → Deploy a Template**, search **pgvector**, and pick one based on
   the official `pgvector/pgvector` image. Deploy it.

## 2. Add the three services from GitHub
For each of `web`, `webhook`, `worker`:
1. In the project: **+ Create → GitHub Repo → MohammadhuAkeel58/Pulse_AI_Assis**.
2. Rename the service (Settings → name) to `web`, `webhook` or `worker`.
3. **Settings → Source → Branch:** `main`.
4. **Settings → Deploy → Custom Start Command:** the command from the table above.
5. Only for **web**: **Settings → Deploy → Pre-deploy Command:** `npx prisma migrate deploy`
   (creates and updates the database tables on every deploy).

## 3. Variables (type them in Railway, never in GitHub)
Open each service → **Variables**.

All three services:
- `DATABASE_URL` → choose **Add Reference** → the database's `DATABASE_URL`
  (the *private* one, not the public one)
- `AI_BASE_URL`, `AI_API_KEY` (and `AI_CHAT_MODEL`, `AI_EMBEDDING_MODEL` if you set them locally)

webhook and worker also:
- `VERIFY_TOKEN`, `APP_SECRET` (webhook)
- `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (webhook and worker)

Copy the values from your Mac's `.env`, one by one. Tip: Railway's
**Shared Variables** (project settings) let you type a value once and use it in
all services.

Do NOT add the `MESSENGER_…` lines yet (Messenger is paused).

## 4. Public addresses
- **web** → Settings → Networking → **Generate Domain**. This is your dashboard.
- **webhook** → Settings → Networking → **Generate Domain**. This is for Meta.

## 5. Move your data (optional)
Your knowledge, questions and test chats are in the database on your Mac. Either
add them again in the online dashboard, or ask Claude to copy them across.

## 6. Create your login on the online database
On your Mac, with the Railway CLI (`brew install railway`, then `railway login`
and `railway link` inside the project folder):

    railway run --service web npm run create-user

(Type the password yourself; it is hidden.)

## 7. Point Meta at Railway
developers.facebook.com → Pulse Chat Assistant → WhatsApp → Configuration →
Webhook → Edit:
- Callback URL: `https://<webhook domain>/webhook`
- Verify token: same as before → **Verify and save**

Then stop ngrok and the programs on your Mac. Send "hi" from your phone.

## Updating later
Work on `dev`, test on the Mac, merge `dev` into `main`. Railway redeploys
`main` by itself.
