# Cam Grid changelog

## 1.21.0
- Automatic backups: the app saves your favorites, settings and history to a file by itself every day and keeps the last 7. Settings > Backup has a new "Automatic backups" button that opens the folder; load one with Import.
- If the app's page ever fails to start again (as in 1.20.1), the app notices, goes back to the page it was installed with, and if that doesn't work offers to install the latest version itself.
- Fixed: the second window's spotlight and the main window's second Duo spotlight were saved under the same name and could overwrite each other. (The main window's second Duo spotlight is picked afresh once after this update.)
- Safer automatic builds: the Electron and build tool versions are now fixed (Electron 45.8.2) instead of "newest at build time", and every build first starts the page in the real app and stops if it doesn't run.
- (Comes with a new installer.)

## 1.20.4
- Fix for the buffering when the second window goes fullscreen: while a window is fullscreen, the app keeps a clear 2x2 pixel window over its bottom-right corner. Anything on top of a fullscreen window (even Task Manager) stopped the buffering for you, so the app now does the same thing quietly. (Comes with a new installer.)

## 1.20.3
- Takes back the 1.20.1 change that stopped Chromium slowing covered windows. It didn't fix the buffering and may have made it worse. (Comes with a new installer.)

## 1.20.2
- Fixes 1.20.1 opening with a dead page (Settings did nothing, favorites didn't show; your data was never touched). The automatic build ran on Windows, which changed the page's line endings, and the page's security checksum no longer matched. The checksum is now worked out the way browsers do, whatever the line endings. (Comes with a new installer, which you need to install by hand this once.)

## 1.20.1
- Possible fix for streams buffering when the second window goes fullscreen: the app no longer lets Windows/Chromium treat a window as covered (and slow its video) just because another window is fullscreen. If it doesn't help, this change will be taken out again.

## 1.20.0
- The second window is back: the ⧉ button in the side panel opens a second window with its own grid, layout and pins. Favorites, hidden rooms and settings are shared, and the app reopens the second window next time (until you close it yourself). Stand-ins, rotation, filling and ⏭ skip rooms the other window shows, the favorites list in each window outlines the favorites showing in either window, and go-live alerts come only from the main window. Closing the main window closes the app. The Windows dropdown is called "Tiles" again. (Comes with a new installer.)

## 1.19.2
- Fixed the window staying on a second monitor that has been switched off. On start, a saved window position on a monitor that isn't there anymore is ignored, so the window opens on the main monitor. If a monitor is switched off or unplugged while the app runs, the window moves to the main monitor. (Comes with a new installer.)

## 1.19.1
- The ⏮ button now only shows after you've used ⏭ on that tile and there is a room to go back to (it no longer records the automatic favorites rotation). It's hidden otherwise.

## 1.19.0
- New ⏮ button next to ⏭: takes a tile back to the room it showed before (up to 10 steps, through ⏭ and the favorites rotation). Rooms that are offline or already on screen are skipped. The button is dimmed when there is nothing to go back to.

## 1.18.0
- The ⏭ button now brings in the live favorite that has been off screen the longest (like the favorites rotation), so every favorite gets a turn before any repeats. Before, it followed the saved order, which differs from the favorites list on screen, and a room you just replaced could come straight back.

## 1.17.0
- Spotlight and Duo: new "Tiles underneath" setting (under Small tiles). With the small tiles on the right or left, that many of them (the last ones) sit in a row under the spotlight and the side strip, and the rest stay at the side. Drag tiles between the two areas to choose which go where. The row has the same size share as the side strip.

## 1.16.0
- Removed the ★ "put in spotlight" button from the tiles. Clicking a tile already does that in the Spotlight and Duo layouts.

## 1.15.0
- The ♥ on a tile now only shows for rooms that aren't favorites yet (to add them). Favorite tiles no longer carry it, which frees room in the tile bar. To remove a favorite, use the favorites list.

## 1.14.0
- A room that is listed as public but whose stream stays frozen (the loop fixed in 1.13.2) is now treated as a dud for 30 minutes: it isn't picked by the favorites rotation, stand-ins or the ⏭ button, and if it's a favorite on screen, a live favorite takes its place (when "Fill in with live favorites" is on). Reloading the tile yourself clears this.

## 1.13.2
- Fixed a reload loop: a room that the live list shows as public but whose player says "offline" was reloaded every minute or so, forever. The frozen-stream check now reloads a tile up to 3 times in a row, logs that it gave up, and then leaves it alone until you reload it, it plays again, or the room's status changes.

## 1.13.1
- The 2-minute wait for an offline room now counts from when the room was first seen offline, even while "Fill in with live favorites" is off. Turning it on replaces rooms that have already been offline for 2 minutes right away, instead of starting the wait again.

## 1.13.0
- A room that goes offline or hides its cam is now only replaced once it has stayed that way for at least 2 minutes (as seen by the live checks). If it comes back sooner, it stays.

## 1.12.0
- New ⏭ button next to each streamer's name: switches that tile to the next live favorite that isn't on screen. A pinned tile keeps its pin.

## 1.11.0
- Rotating the spotlight in the Duo spotlight layout now moves both big tiles to the next two tiles each time, instead of the second one only following the first. A big tile never rotates into the other big tile's place, and a pinned one stays where it is.

## 1.10.1
- Fix: "What's new" in Settings never loaded, because it shared an id with the Log box. The publish scripts now stop if the page ever has two elements with the same id.

## 1.10.0
- Removed the second window (and the favorites outline across windows) added in 1.8.0 and 1.9.0. A second window can't make streams run smoother, because every stream still costs the same bandwidth and processing. The Tiles dropdown is called "Windows" again.

## 1.9.0
- The favorites list in each window outlines the favorites showing in either window's grid, including stand-ins.

## 1.8.0
- A second window: the ⧉ button in the side panel opens a second grid with its own rooms, layout and pins. Favorites, hidden rooms and settings are shared, and the app reopens the second window next time. Stand-ins, rotation and filling skip rooms the other window shows, and go-live alerts come only from the main window.
- The "Windows" dropdown is now called "Tiles", so it isn't confused with the second window.

## 1.7.1
- The "Windows" dropdown now goes up to 17.

## 1.7.0
- A "Windows" dropdown (1 to 16, later 17) under Layout sets how many tiles the grid has. Going up fills it with live favorites, then the most watched live rooms. Going down closes the newest unpinned tiles, and Undo close brings them back.

## 1.6.2
- Fix: streams could come back black or paused after the window was out of sight for a while (screen saver, lock). After more than a minute away, they now reload when the window is visible again.

## 1.6.1
- Fix: streams could stay black after the window was minimized, because the "window restored" signal was sometimes missed. They now start again whenever the window is visible or focused, and the log shows when they pause and resume.

## 1.6.0
- A log box in Settings shows what the app is doing and any errors (crashed or frozen streams, failed loads, live-check problems), kept between restarts, with Copy and Clear.

## 1.5.0
- A counter under the favorites list shows how many favorites you have and how many are online (private and group shows count as online).

## 1.4.0
- Settings → Updates has a "What's new" box showing this list.

## 1.3.0
- Pin a tile (📍 in its bar) to keep it out of the automatic rotations.

## 1.2.0
- Rotate favorites: a checkbox under "Show live only" swaps the favorite that has been on screen longest for the live favorite that has been off screen longest, every N seconds.

## 1.1.0
- Hotkeys in Settings: Mute all, Fullscreen the grid and Next tile. They also work while a stream has focus.

## 1.0.2
- Sound is set again every 10 seconds, so a stream that restarts or comes back muted starts playing again.

## 1.0.1
- One "Install update" button in Settings → Updates (installs the app build when there is one, otherwise the page).

## 1.0.0
- First stable release.
- Streams can no longer ask for the camera, microphone, location or notifications, and the grid page only runs its own script.

## Earlier versions (0.0.x)
- Layouts, favorites with live status, stand-ins, go-live alerts, Browse live rooms, hidden rooms, undo close, frozen-stream reload, pause while minimized, custom background, backups, and self-updates from GitHub.
