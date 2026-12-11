# StyleSync Lite — AI Wardrobe & Stylist for Free Hosting

> The StyleSync digital wardrobe and AI stylist, rebuilt to run on free hosting. Google Gemini finds and names every piece in your photos, so the whole app (wardrobe, weather-aware stylist, 360° 3D model, Try-On Studio, hair & beard advisor, planner and insights) fits on a free 512 MB server and costs ₹0 a month.

![StyleSync Lite home screen](docs/screenshots/dashboard.png)

---

## 🌟 Key Features

### 1. 👕 Wardrobe With Gemini Photo Recognition
- **Every Piece Found**: Gemini returns every garment, shoe and accessory in a photo, each with a type and a bounding box.
- **Clean Cut-Outs**: The server merges duplicates (like a pair of shoes found as two boxes), crops each piece and measures its colours in CIELAB. Product shots on a plain background are cut out so the 3D model wears just the garment.
- **Never Fails**: If Gemini is busy or out of quota, Lite tries other Gemini models, then falls back to the file name and the photo's colours.
- **Detect Again**: Re-reads any item that was tagged wrongly.
- **Watches & Perfumes**: Watch details, plus 166 perfumes and attars with notes-based profiles.

---

### 2. ✨ AI Stylist
- **Context-Aware Looks**: Occasion, day or evening, any day up to a week ahead, and live weather for your city.
- **Built Only From Your Wardrobe**: Every combination is scored for colour harmony, occasion, weather, formality, style and freshness.
- **Complete Styling**: The right watch, a perfume with how many sprays, and how to style your hair and beard.
- **Learns Your Taste**: **Love it**, **Not me**, **Save** and **Wore it** train your personal taste model.

---

### 3. 🧍 3D Model & Try-On Studio
- **360° 3D Avatar**: Skin tone, build, face shape, 91 haircuts and 39 beard styles plus clean-shaven.
- **Your Real Clothes**: Items added from a photo wear the photo itself.
- **3D Try-On**: Mix pieces on your model with a live style score. Works without any paid service.
- **Photo Try-On (optional)**: The outfit on your own photo, with a Gemini key that has billing turned on.

---

### 4. 💇 Hair & Beard, Planner, Insights
- **Private Face Scan**: Face shape and undertone from an on-device scan, with ranked haircuts, beards and a barber script.
- **Week Planner**: Auto-plans 7 days against the forecast.
- **Insights & Share Links**: Cost per wear, closet gaps, colour palette, and public links to saved looks.

---

### 5. ☁️ Built for Free Hosting
- **Under 512 MB**: No on-server vision models, so it fits Render's free instance.
- **Photos in MongoDB**: Resized WebP photos are stored in MongoDB, so they survive free-host restarts.
- **Email Over HTTPS**: Sign-up codes go through Brevo's HTTPS API, because free hosts block SMTP.
- **One-Click Deploy**: A ready `render.yaml` blueprint.
- **Android Ready**: The StyleSync Android app connects to Lite.

---

## 📸 Screenshots

| AI Stylist | Try-On Studio |
| :---: | :---: |
| ![AI stylist](docs/screenshots/stylist.png) | ![Try-On Studio](docs/screenshots/try-on.png) |

![Wardrobe](docs/screenshots/wardrobe.png)

<p>
  <img src="docs/screenshots/mobile-home.png" alt="StyleSync Lite home on a phone" width="260" />
  &nbsp;
  <img src="docs/screenshots/mobile-stylist.png" alt="AI stylist on a phone" width="260" />
</p>

---

## ⚖️ How It Differs From StyleSync

| | StyleSync | StyleSync Lite |
| :--- | :--- | :--- |
| Photo recognition | FashionSigLIP, SegFormer and ORMBG on the server (about 1.5 GB of memory) | Gemini finds each piece; the server crops it and names its colours |
| Works without any API key | Yes | Yes, but photos then only get their colours, and you pick the type |
| Memory needed | About 1.5 GB | Under 512 MB |
| Photo storage | Disk or Cloudinary | MongoDB when configured, otherwise disk, or Cloudinary |
| Email codes | SMTP | Brevo's HTTPS API, or SMTP |
| Hosting | Your computer, a VM, or a paid instance | Render's free plan, with a one-click blueprint |
| Default ports | 43117 (web) and 43118 (API) | 43217 (web) and 43218 (API), so both can run side by side |

Everything else (the outfit engine, taste model, 3D model, grooming catalogue, perfumes, API routes) is the same.

---

## 🚀 Setup & Installation (Free Deployment)

You need free accounts on **GitHub**, **[MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register)** and **[Render](https://render.com)**, plus a free **[Gemini API key](https://aistudio.google.com/apikey)**.

### 1. Push This Project to GitHub
Create a new, empty GitHub repository (for example `stylesync-lite`), then from inside this folder:
```bash
git init
git add .
git commit -m "StyleSync Lite"
git branch -M main
git remote add origin https://github.com/<you>/stylesync-lite.git
git push -u origin main
```
`render.yaml` must be at the top of the repository. `.gitignore` already keeps `server/.env`, `node_modules` and local data out of it.

### 2. Create the Database (MongoDB Atlas)
1. Create a free **M0** cluster.
2. **Database Access** → add a user with a password (letters and numbers only keeps the connection string simple).
3. **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`). Render's free plan has no fixed IP address, so this is required.
4. **Connect → Drivers** → copy the connection string, put your password in it, and add a database name after the host:
   ```
   mongodb+srv://stylesync:PASSWORD@cluster0.abcde.mongodb.net/stylesync?retryWrites=true&w=majority
   ```
Photos are saved as small WebP files (usually well under 150 KB), so the free 512 MB cluster holds thousands of them.

### 3. Deploy on Render
1. In Render, choose **New → Blueprint** and pick your repository.
2. Render reads `render.yaml` and asks for:
   - `MONGODB_URI` — the connection string from step 2;
   - `GEMINI_API_KEY` — your Gemini key.
3. Click **Apply**. The first build takes a few minutes, then you get an address like `https://stylesync-lite.onrender.com`.

Open it, try a demo account, and check **My Model & profile → Services**: Database should say **MongoDB**, Photo storage **MongoDB** and Photo detection **Gemini**.

### 4. (Optional) Real Email Codes
The blueprint sets `EMAIL_VERIFICATION=off`, so people can sign up straight away. To send sign-up and password-reset codes:
1. Create a free [Brevo](https://www.brevo.com) account (300 emails a day) and verify your sender address under **Senders**.
2. Create an API key at **Settings → SMTP & API → API keys**.
3. In Render → your service → **Environment**, add `BREVO_API_KEY` and `MAIL_FROM` (for example `StyleSync <you@example.com>`), and delete `EMAIL_VERIFICATION`.

### 5. (Optional) Continue With Google
Create a **Web application** OAuth client ID at [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials), add your `https://…onrender.com` address under **Authorised JavaScript origins**, and set `GOOGLE_CLIENT_ID` in Render's Environment tab.

### 💸 What "Free" Means Here
- **Render** puts free services to sleep after 15 minutes without visitors; the next visit wakes it within a minute. 750 free hours a month covers one app running all month.
- **Gemini's free tier** has per-minute and per-day limits for each model. When one runs out, Lite moves to the next. Photo try-on and hair preview generate images, which need billing; everything else stays free.
- **MongoDB Atlas M0** is free with no time limit, with 512 MB of storage.

---

## 💻 Run It Locally

Requires **Node.js 20.19+ or 22.12+**.
```bash
npm run setup
cp server/.env.example server/.env   # then add GEMINI_API_KEY
npm run dev
```
Open **http://localhost:43217**. Without `MONGODB_URI`, data is kept in `server/data` and photos in `server/uploads`. Sign-up codes are printed in the terminal on a `[mail]` line until email is configured.

To try the production setup Render uses:
```bash
npm run render-build
npm start            # the app and API on http://localhost:43218
```

| Command | What it does |
| :--- | :--- |
| `npm run setup` | Checks the Node version and installs all dependencies |
| `npm run dev` | API and web app with hot reload |
| `npm run build` | Production build of the web app |
| `npm start` | API plus the built app on one port |
| `npm run render-build` | The build Render runs: client build, then server production dependencies |
| `npm test` | Server test suite |
| `npm run reset-data` | Deletes local data and photos |

---

## 📖 How to Use

1. **Explore**: Open your site and click **Male demo** or **Female demo**, or create an account.
2. **Shape Your Model**: Set your city and make **My Model** look like you.
3. **Add Your Wardrobe**: Upload photos in **Add to wardrobe**; Gemini splits and tags every piece.
4. **Get Styled**: Open **AI Stylist**, pick an occasion, and train your taste with **Love it** and **Not me**.
5. **Try, Plan & Share**: Mix pieces in **Try-On**, auto-plan the week in **Planner**, and share saved looks.

---

## 📱 Use It on Android

Install `StyleSync-Android.apk` from the main StyleSync project. On its **Connect** screen, enter your Lite address (for example `https://stylesync-lite.onrender.com`) and tap **Connect**. Camera uploads, the face scan, the 3D model and Google sign-in all work.

To make **Get the Android app** on your site offer the APK, upload it somewhere public (for example a GitHub release) and set `ANDROID_APK_URL` to its link.

---

## ⚙️ Configuration

Set these in Render's **Environment** tab, or in `server/.env` locally. `server/.env.example` explains each one.

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Recognises clothes in photos and writes the stylist's notes. Without it, uploads keep only their colours |
| `GEMINI_MODEL`, `GEMINI_IMAGE_MODEL` | Override the Gemini models |
| `MONGODB_URI`, `MONGODB_DB` | MongoDB connection; photos are stored there too unless Cloudinary is set |
| `JWT_SECRET` | Session secret (the blueprint generates one) |
| `BREVO_API_KEY`, `MAIL_FROM` | Email codes through Brevo's HTTPS API |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Email codes through SMTP, where the host allows it |
| `EMAIL_VERIFICATION` | `off` skips email codes |
| `GOOGLE_CLIENT_ID` | Enables **Continue with Google** |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Store photos on Cloudinary instead |
| `ANDROID_APK_URL` | Where **Get the Android app** links to |
| `OPENWEATHER_API_KEY` | Use OpenWeather instead of the free Open-Meteo |
| `PORT`, `WEB_PORT`, `DATA_DIR`, `UPLOADS_DIR` | Local ports and folders |

---

## 📁 Repository Structure

```text
stylesync-lite/
├── client/                    # React web app (same interface as StyleSync)
│   ├── src/pages/             # Home, Wardrobe, AI Stylist, Try-On, Hair & Beard, Planner, Insights…
│   ├── src/components/        # UI components, the 3D model and the face scan
│   └── public/                # Icons and PWA images
├── server/
│   ├── src/routes/            # REST endpoints
│   ├── src/engine/            # Outfit scoring, colour harmony, taste model, watch & perfume pairing
│   ├── src/lib/               # Gemini photo detection, images, mail (Brevo / SMTP), auth
│   ├── src/services/          # Weather & forecast, starter wardrobes
│   ├── src/catalog/           # Demo and starter wardrobe data
│   ├── src/db/                # MongoDB (with photo storage) and the local JSON store
│   ├── test/                  # Automated tests
│   └── .env.example           # Every setting, documented
├── shared/                    # Garment taxonomy, colour science, grooming catalogue, perfumes
├── scripts/                   # Node version check
├── docs/screenshots/          # Images used in this README
├── render.yaml                # One-click Render blueprint
└── package.json               # Root scripts (setup, dev, build, start, test, render-build)
```

---

## 🩺 Troubleshooting

| Problem | Fix |
| :--- | :--- |
| The site takes a while to open | The free instance was asleep. It wakes up within a minute. |
| Render build fails | Make sure `NODE_VERSION` is `22` in the Environment tab, and that `render.yaml` is at the top of the repository. |
| Logs say `MongoServerSelectionError` | Check the password in `MONGODB_URI` and that Atlas **Network Access** allows `0.0.0.0/0`. |
| Uploads only get colours, not types | `GEMINI_API_KEY` is missing, or every Gemini model is busy or out of quota. Wait a few minutes, then use **Detect again** on the item. |
| Accounts disappear after a while | `MONGODB_URI` isn't set, so data was kept on Render's temporary disk. |
| No sign-up code arrives | Add `BREVO_API_KEY` and a verified `MAIL_FROM`, or set `EMAIL_VERIFICATION=off`. |
| Google says `origin_mismatch` | Add your exact `https://…onrender.com` address to the OAuth client's authorised origins. |
| Photo try-on says it needs billing | Image generation isn't on Gemini's free tier; turn on billing for the key. The 3D try-on works without it. |

---

## 🛡️ Privacy & Security

- **Secrets Stay Out of the Code**: Keys live in Render's Environment tab or in `server/.env`, which is git-ignored. Never commit it.
- **What Gemini Sees**: Wardrobe photos are sent to Google Gemini for recognition. Selfies for the face scan are analysed on your device and never uploaded for the scan.
- **Protected Accounts**: Passwords are hashed with bcrypt, sessions use an http-only cookie (web) or a Bearer token (app), and email codes expire with limited tries.
- **Your Database, Your Data**: Accounts, wardrobes and photos are stored in your own MongoDB Atlas cluster.
