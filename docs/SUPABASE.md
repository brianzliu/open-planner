# Set up Supabase sync

Open Planner's web app can sync to a shared Supabase project you operate or to a project each user owns. Use HTTPS in production or localhost for development. Either cloud option uses Supabase Auth for sign-in and encrypts planner contents in the browser with a separate workspace passphrase.

## Create and configure a project

1. In [Supabase](https://supabase.com/dashboard/new), create a project in a **Free** organization. Keep the database password somewhere safe for administration.
2. Open the project's **SQL Editor**. Paste and run the [Open Planner migration](../supabase/migrations/20261209000000_open_planner_sync.sql). You can also download the SQL from **Settings → Connections → Supabase sync → Connect → Set up a Supabase project**.
3. Open **Authentication → Hooks**. Add a **Before User Created** hook, select **Postgres**, and choose `public.open_planner_before_signup`. This shows a clear error when the project is full. The migration's database trigger also checks the cap during account creation. [Supabase Auth hooks](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
4. Under **Authentication → Sign In / Providers**, enable **Email** and allow new users to sign up. Keep **Confirm email** on for public signups, and keep anonymous sign-ins off. Under **Authentication → URL Configuration**, set the **Site URL** and add the exact Open Planner URL to **Redirect URLs**. For Vite development, use `http://127.0.0.1:5173/`. For a production site, use its HTTPS URL, including any base path and trailing slash. The connection dialog shows the URL the app uses. [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
5. If people outside your Supabase organization will sign up, configure **Authentication → SMTP** with your own email provider. Supabase's built-in sender is restricted to project team addresses and has a shared sending limit. Configure the email rate limit for the number of signups your provider can handle. [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
6. In the project's **Connect** dialog, copy the **Project URL** and **Publishable key**. Use `sb_publishable_…` or a legacy `anon` JWT. Keep the database password, service-role key, and secret API keys out of the frontend. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Offer hosted sync to your users

Copy `.env.example` to `.env.local` and set these variables. If you deploy through a static host, add the same build-time variables there and redeploy.

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
```

Run `npm run dev` locally or `npm run build` to build your deployed site. In **Settings → Connections → Supabase sync**, choose **Connect**, then **Create account**. Confirm your email, sign in, choose a workspace passphrase, and select **Sync this browser**. The **Authentication → Users** page is where the project owner manages accounts. Deleting an Auth user also deletes that user's cloud workspace and attachments.

## Connect a project you own

Create and configure your project using the same steps above. Open **Settings → Connections → Supabase sync → Connect**. Choose **Use your own Supabase project** if a hosted project is offered. Paste your URL and publishable key and select **Use this project**. If you're already signed in, sign out to switch projects.

On each browser profile, set up the same project before signing in. Open confirmation and password-reset links in the browser profile that requested them. On a new device, unlock the cloud planner and choose **Use cloud copy**. If a browser already has different data, selecting either copy replaces the other after confirmation. If both devices edit the same planner before syncing, Open Planner asks which copy to keep.

## Capacity on the Free plan

Supabase currently includes 50,000 monthly active Auth users across a Free organization and 500 MB of database storage per project. Monthly active users are measured separately from Open Planner's registered-account cap, and a busy project may reach its database, egress, or email limits sooner. [Supabase billing limits](https://supabase.com/docs/guides/platform/billing-on-supabase)

The migration defaults to a ceiling of **50,000 registered accounts**, including pending confirmations, **20 MB of stored data per workspace**, and **300 MB of stored workspace data across the project**. New signups and requests that grow a workspace are also checked against a **400 MB PostgreSQL database size threshold** to leave headroom for Auth data, indexes, and database overhead. The actual number of people the project can support depends on usage, especially attachments. When signup capacity runs out, users can keep planning in their browsers or use their own project. When a cloud workspace fills up, users can continue to edit locally and remove data to resume sync.

Project owners can adjust the limits in **SQL Editor**. For example, to test a two-account project:

```sql
update open_planner_private.capacity
set max_accounts = 2
where singleton;
```

Set `max_accounts` back to your chosen limit after testing. Consult Supabase **Usage** when adjusting `max_workspace_bytes`, `max_total_bytes`, or `max_database_bytes`. User-owned projects have their own limits and usage. If a single upload is too large for the gateway, sync smaller groups of attachments.

## What is private

- Each cloud account can access only its own workspace and attachments through the Data API. Supabase stores account emails, encrypted contents, attachment IDs, sizes, and other operational metadata.
- To-dos, notes, lists, local calendar events, plugin data, chat histories, and files attached to chats are encrypted in the browser before upload. Google Calendar events remain with Google. API keys, authentication tokens, and private calendar feed URLs stay in the browser. AI requests continue to use the AI provider you configured.
- Save your workspace passphrase separately from your Supabase password. The passphrase is used in memory in the current tab, so reloads and other devices require unlocking again. Email account recovery only resets the account password. If you lose the passphrase, an existing browser copy can still be used locally.
- Your offline planner stays in your browser profile after you sign out. Use a separate browser profile for each person sharing a device.
