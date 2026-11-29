# P02 Hotel Guest Service Request App

A web app where hotel guests raise service requests from their room (QR code, no sign-in) and staff assign, track and close them within target times. Built for user stories US01 to US15.

Stack: plain HTML, CSS and JavaScript (no build step) hosted on **Netlify**, code on **GitHub**, database, sign-in and security on **Supabase** (project `hokpipehkeonlcdsezul`, already set up).

## Folder layout
```
public/            the website (this is what Netlify publishes)
  index.html       guest app            /?room=204
  staff.html       staff dashboard      /staff.html   (also /staff)
  cards.html       printable QR cards   /cards.html   (also /cards)
supabase/schema.sql      full database setup (already applied to your Supabase project)
supabase/demo_helpers.sql  reset the demo, force an overdue request
netlify.toml       tells Netlify to publish the "public" folder
```

## Deploy: GitHub then Netlify

### 1. Put the code on GitHub
1. Unzip the file. Open the folder `hotel-guest-service-app`.
2. On github.com click **New repository**. Name it `hotel-guest-service-app`, choose **Private** (recommended), leave "Add a README" unticked, click **Create repository**.
3. Upload, either way:
   - **Command line** (inside the unzipped folder):
     ```
     git init
     git add .
     git commit -m "P02 Hotel Guest Service Request App"
     git branch -M main
     git remote add origin https://github.com/YOUR-USERNAME/hotel-guest-service-app.git
     git push -u origin main
     ```
   - **Without the command line:** on the empty repository page click **uploading an existing file** and drag in everything inside the folder (the `public` and `supabase` folders, `netlify.toml`, `README.md`, `.gitignore`), then **Commit changes**.
4. Check that `netlify.toml` and the `public` folder are visible at the top level of the repository.

### 2. Publish with Netlify
1. Sign in at app.netlify.com (use "Sign up with GitHub" if you are new).
2. **Add new project** (or "Add new site") > **Import an existing project** > **GitHub**. Allow access and pick `hotel-guest-service-app`.
3. Leave the settings as they are: branch `main`, build command empty, publish directory `public` (it is read from `netlify.toml`). Click **Deploy**.
4. After about 30 seconds you get an address like `https://something.netlify.app`. Optionally rename it under **Project configuration > Change project name**.
5. Every time you commit a change on GitHub, Netlify republishes automatically.

No environment variables and no Supabase settings need changing. The Supabase address and public key are already in `public/config.js` (they are meant to be public; the database is protected by Row Level Security).

### 3. Print the room QR cards (after step 2)
Open `https://YOUR-SITE.netlify.app/staff.html`, sign in as the manager, click **Room QR cards**, enter rooms such as `101-120`, press **Generate cards** and **Print** (or "Save as PDF"). Generate them on the live address so each QR code points to it.

## Rules the app enforces
- Guests need no account. Each device keeps a private random key, so a guest sees only their own requests.
- Roles: manager (everything), supervisor (assign, start, complete), staff (own tasks; can start unassigned requests). Everyone on staff can use Lost & Found.
- Staff can only start or complete requests assigned to them or unassigned; supervisors and the manager can act on any. Every Start and Complete records who and when.
- A request not completed after its target time shows a red Overdue flag; completing it later counts as a late completion in the report.
- Request IDs look like R-0001. Pressing Send twice within 10 seconds returns the same request.
- Report days use India time.

## Adding staff later
Supabase Dashboard > Authentication > Users > Add user (tick auto-confirm), then Table Editor > `staff_profiles` > Insert row: `id` (the new user's id), `full_name`, `role` (manager, supervisor or staff) and `department`.

## Scope
US01 to US15 only. The Sprint 3 ideas (US16 live updates, US17 cancel and quantity, US18 overdue pinning) are intentionally not built.
