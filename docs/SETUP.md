# Set up Open Planner

Install Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or later. Clone the repository and start Vite from its root.

```sh
git clone https://github.com/brianzliu/open-planner.git
cd open-planner
npm ci
npm run dev
```

Open the local URL printed by Vite. On first launch, choose your plugins or skip setup. Create a to-do and refresh the page to check that the same browser profile retains it. A Google account is optional.

## Check the production build

```sh
npm run build
npm run preview
```

The build runs TypeScript checks and writes the static site to `dist/`. Open the preview URL printed in the terminal. Browser storage is specific to the origin, so a preview on another port starts with its own data.

[Connect Google Calendar](../README.md#connect-google-calendar) · [Develop a plugin](PLUGINS.md)
