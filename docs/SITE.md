# The website

The website is a static page in [`site/`](../site) with the browser planner at `/app/`. It deploys to GitHub Pages and works under a project path such as `https://<user>.github.io/open-planner/`.

```sh
npm run dev:site      # the website at http://127.0.0.1:5174
npm run build:site    # builds the planner into dist-site/app and the website into dist-site
npm run preview:site  # serves dist-site
```

The hero runs the real planner in an iframe at `app/?demo`. Demo mode ([`src/demo-env.ts`](../src/demo-env.ts)) keeps a made-up account in memory, so it never reads or changes a visitor's own planner data, and it answers the AI chat from a script. In `dev:site`, run the planner separately because `/app/` only exists in a built site.

## Publish with GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The [Deploy website](../.github/workflows/pages.yml) workflow builds and publishes the site.

## Turn on the sign-up form

The sign-up form creates accounts in the Supabase project described in the [Supabase setup guide](SUPABASE.md). Without a project, the form is disabled and says so.

1. Set up the project, including the migration and the **Before User Created** hook.
2. In the repository, open **Settings → Secrets and variables → Actions → Variables** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Both are public values. Never add a secret or service-role key.
3. In Supabase, open **Authentication → URL Configuration**. Set the **Site URL** to the website and add the planner's address, for example `https://<user>.github.io/open-planner/app/`, to **Redirect URLs**.
4. Run the workflow again from **Actions → Deploy website → Run workflow**.
