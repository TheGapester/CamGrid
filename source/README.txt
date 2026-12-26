CAM GRID - DESKTOP APP
======================

What's in this folder
---------------------
  app\index.html   the grid itself
  main.js          the app: window, per-tile sound, live check, link handling
  preload.js       the few things the grid page is allowed to ask the app to do
  package.json     app name, version and build settings
  build\icon.png   the app icon


ONE-TIME SETUP
--------------
1. Install Node.js (the "LTS" version) from https://nodejs.org
   Use the normal Windows installer and accept the defaults.

2. Unzip this folder somewhere permanent, e.g. Documents\cam-grid-app

3. Open the folder in File Explorer, click the address bar, type  cmd  and press Enter.
   A black command window opens in this folder.

4. Type this and press Enter (it downloads Electron and the build tools, in the exact
   versions listed in package-lock.json; takes a few minutes):

       npm ci


TRY IT
------
In the same command window:

       npm start

The app opens. Close it when you're done looking.


MAKE THE INSTALLER
------------------
In the same command window:

       npm run dist

When it finishes, open the new "dist" folder and run the "CamGrid-Setup" file.
It asks for administrator permission (it installs for all users, e.g. into
Program Files) and adds Cam Grid to the Start menu and the desktop.
Installing a newer build over an older one replaces it; your settings are kept.

Windows may say "Windows protected your PC" because the installer isn't signed by a
publisher. Click "More info", then "Run anyway".


UPDATES
-------
Updates come from the public GitHub repo named in package.json ("updateRepo",
TheGapester/CamGrid). The app checks it by itself when it starts; see Settings > Updates.
Nothing personal is published: favorites, settings and the affiliate code stay on your PC.

One-time setup on the PC you build on:
  1. Install the GitHub CLI:   winget install GitHub.cli
  2. Sign in:                  gh auth login        (as TheGapester)

Version numbers (MAJOR.MINOR.PATCH): PATCH for fixes (1.0.1), MINOR for new features
(1.1.0), MAJOR for big or breaking changes (2.0.0). Lower numbers reset to 0.

Before each publish, add a "## x.y.z" entry for the new version at the top of CHANGELOG.md
(the publish scripts stop if it's missing). It goes to the repo and to Settings > Updates > What's new.

Grid changes only (app\index.html, no rebuild): raise UI_VERSION near the top of the
file, then run:
  npm run publish-update
Apps install it from Settings > Updates ("Install update").

Changes to main.js or preload.js, and Electron updates, need a new app build. One command
builds the installer, uploads it to the repo's Releases and publishes the grid page too:
  npm run release
Apps then offer "Install update" (also as a pop-up when they start). Windows asks for
permission once, the update installs quietly, and Cam Grid reopens.

AUTOMATIC PUBLISHING (GitHub does it)
The repo also holds this folder's files under source\, and a workflow (.github\workflows\
publish.yml) that runs on GitHub whenever source\ changes. It first starts the grid page in
the real Electron (scripts\smoke.js) and stops if the page doesn't run. Then it publishes the
page, and when main.js, preload.js, build\ or the tool versions changed it first builds the
installer on a GitHub Windows machine and uploads it to Releases. Failed runs show under the repo's Actions tab (and
GitHub emails you). The commands above still work on this PC as a fallback.

The app only accepts files from that repo that match the checksums published with them.

Electron and the build tools are fixed versions (package.json and package-lock.json), so a
build never picks up an untested Electron by itself. To move to a newer Electron, change the
two version numbers in package.json, run "npm install" to refresh package-lock.json, and
run "npm start" once to check that tiles still play.

AUTOMATIC BACKUPS
The app saves favorites, settings and history once a day to %APPDATA%\Cam Grid\backups and
keeps the last 7 files (Settings > Backup > Automatic backups opens the folder). Load one
with Import.
