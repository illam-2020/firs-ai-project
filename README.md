# AiCutOut — AI Background Remover

A fast, private background remover that runs **entirely in the browser** using the
[`@imgly/background-removal`](https://github.com/imgly/background-removal-js)
IS-Net model. No uploads, no accounts, no watermarks.

It also includes a **Saved link** box where you can keep a URL (or any text),
open it in a new tab, and — once cloud sync is enabled — see it on every device.

## Features

- Drag & drop background removal (PNG / JPG / WEBP, up to 20 MB)
- Transparent or colored backgrounds, download as PNG
- Saved link box with **Load** (opens in a new tab) and **Save**
- Saved link persists locally and can sync across devices via Supabase

## Run locally

ES modules and WebAssembly need a real HTTP origin (not `file://`):

```bash
python -m http.server 8000
# then open http://localhost:8000
```

## Enable cross-device sync (Supabase)

Without this step the saved link is stored **only in the current browser**.
To make it visible on all devices, use a free Supabase project:

1. Create a project at <https://supabase.com> (free tier is enough).
2. Open **SQL Editor** and run:

   ```sql
   create table if not exists public.shared_links (
     id text primary key,
     content text not null default '',
     updated_at timestamptz not null default now()
   );

   alter table public.shared_links enable row level security;

   create policy "read shared link"
     on public.shared_links for select using (true);

   create policy "insert shared link"
     on public.shared_links for insert with check (true);

   create policy "update shared link"
     on public.shared_links for update using (true) with check (true);

   grant select, insert, update on public.shared_links to anon;
   ```

3. In **Project Settings → API**, copy the **Project URL** and the **anon public key**.
4. Paste them into the `CLOUD` object at the top of `shared.js`:

   ```js
   const CLOUD = {
     url: "https://your-project.supabase.co",
     key: "your-anon-public-key",
     table: "shared_links",
     id: "main",
   };
   ```

5. Reload the page. The badge should read **"☁ Synced across devices"**, and the
   link will follow you between devices (refreshed every ~10 seconds).

> The anon key is designed to be public; access is limited by the row-level
> security policies above. Anyone who has the page can read and update this one
> shared row, so don't store secrets in it.

## Deploy

It's a static site — host it anywhere with HTTPS:

- **Cloudflare Pages** (recommended: unlimited bandwidth)
- **GitHub Pages** (Settings → Pages → deploy from `main`)
- **Netlify** / **Vercel** / **Render**

## Credits

Built by [@Illanthenral](https://github.com/Illanthenral).
