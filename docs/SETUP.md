# Set up Open Planner

On your Mac, install the Xcode command-line tools (`xcode-select --install`) and Node.js 20.19 or later in the 20.x series, or Node.js 22.12 or later. Clone the repository and build the app from its root.

```sh
git clone https://github.com/brianzliu/open-planner.git
cd open-planner
npm ci
./macos/build.sh
open "build/macos/Open Planner.app"
```

The build produces a locally signed app for macOS 13 or later on Apple Silicon and Intel. Open it from Finder or drag it to Applications. On first launch, choose your plugins or skip setup. A Google account is optional.

To move tasks, notes, and local events from a browser profile, enable **Import and export** in both copies of Open Planner. Save a JSON backup from the browser and restore it in the Mac app. Restoring replaces the current planner data in the app.

## Develop the planner interface

Run Vite for fast frontend changes while developing plugins. The development URL and the Mac app have separate data stores.

```sh
npm run dev
npm run build
```

`npm run build` type-checks the frontend and writes the files the Mac app bundles to `dist/`. Run `./macos/build.sh` again to try your changes in the app.

[Connect Google Calendar](../README.md#connect-google-calendar) · [Develop a plugin](PLUGINS.md)
