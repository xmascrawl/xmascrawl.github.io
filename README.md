# 🎄 Christmas Bar Crawl

A festive bar crawl site. Guests accept or decline the invitation, see every stop on a map in order, and upload photos of their drinks at each bar. With the shared feed turned on, everyone sees everyone's photos.

## 1. Put the site on GitHub (about 5 minutes)

1. On github.com click **New repository**, name it something like `xmas-crawl`, make it **Public**, and create it.
2. Click **Add file → Upload files**, drag in `index.html`, `style.css`, `app.js` and `config.js`, then click **Commit changes**.
3. Go to **Settings → Pages**. Set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**, then click **Save**.
4. After a minute or two the site is live at `https://YOUR-USERNAME.github.io/xmas-crawl/`. Text that link to your crew.

## 2. Turn on the shared photo feed (free, about 10 minutes)

GitHub Pages can't store uploads by itself, so the photos go to a free **Supabase** storage bucket.

1. Sign up at **supabase.com** and click **New project**. Any name and password will do, and the free plan is fine.
2. In the left menu open **Storage → New bucket**. Name it exactly `crawl-photos`, switch **Public bucket** ON, and create it.
3. In the left menu open **SQL Editor**, paste this in and click **Run**:

   ```sql
   create policy "crawl photos: anyone can view"
     on storage.objects for select to anon
     using (bucket_id = 'crawl-photos');

   create policy "crawl photos: anyone can upload"
     on storage.objects for insert to anon
     with check (bucket_id = 'crawl-photos');
   ```

4. Open **Project Settings → API** (it may be called *Data API* or *API Keys*). Copy the **Project URL** and the **anon public** key.
5. Paste both into `config.js`:

   ```js
   supabase: {
     url: "https://abcdxyz.supabase.co",
     anonKey: "eyJhbGciOi...",
     bucket: "crawl-photos",
   },
   ```

6. Upload the updated `config.js` to GitHub (Add file → Upload files, which replaces the old one).

That's it. Each photo now appears in the **Crew photos** section on everyone's phone, labeled with the person's name and the stop. The feed refreshes every 30 seconds. If someone has no signal, their photo is saved on their phone and uploads automatically later.

> The anon key is meant to be public, so it's fine in the site's code. The policies above only allow viewing and adding photos, not deleting. You can delete photos yourself in the Supabase dashboard under Storage.

## Seeing who's coming (host only)

Every time someone taps **Accept** or **Decline**, it's saved to your Supabase project. Guests can't see this list. Only you can.

1. Go to **supabase.com/dashboard**, open the **xmas-crawl** project, then **Table Editor**.
2. Open **rsvp_list** for a clean list with one row per person, showing their latest answer (accepted or declined) and when they answered.
3. **crawl_rsvps** has the full history, including anyone who changed their mind.

## Settings in `config.js`

| Setting | What it does |
|---|---|
| `requireOrder` | `true` means each stop unlocks only after a drink is logged at the previous one |
| `checkLocation` | `true` means guests must be within `checkRadiusMeters` of the bar (by phone GPS) to upload |
| `stops` | The bars, in crawl order |

## Testing

Add `?reset` to the end of the URL to clear your RSVP and photos on that phone and start over. This doesn't delete anything from the shared feed.
