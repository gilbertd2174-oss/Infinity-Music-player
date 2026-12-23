# Infinity Player 1.2.0

**Download: [latest version](https://github.com/gilbertd2174-oss/Infinity-Music-player/releases/latest)**

Plays your own audio files, internet radio and podcasts. One interface, three shells:

| Platform | Shell | Get it running |
|---|---|---|
| Windows | Electron (`electron/`) | run the Setup file, or `npm run dist:win` (needs NSIS) |
| Linux | Electron (`electron/`) | install the .deb or run the AppImage, or `npm run dist:linux` |
| iPhone and iPad (iOS 16.4+) | Capacitor (`ios/`) | needs a Mac, steps below |

## iPhone
1. On a Mac with Xcode and Node 22: `npm install`, then `npm run ios`. Xcode opens.
2. Click **App** in the left column, then **Signing & Capabilities**, and pick your Apple ID under Team.
3. Plug in the iPhone, choose it at the top, press Run.

A free Apple ID install lasts 7 days. TestFlight and the App Store need the paid Apple Developer Program.
## Publishing a new version
Change the version in `package.json`, then Actions > Build Infinity Player > Run workflow. It builds Windows and Linux, installs and plays test files on both, compile-checks iOS, and publishes the downloads on the Releases page.

## Where things are
- `src/engine.js` playback, queue, shuffle, equaliser. `src/platform.js` everything device-specific.
- `src/online.js` radio (Radio Browser directory) and podcasts (Apple's podcast search, RSS).
- `src/style.css` the 8 INFINITY skins. `src/controls.js` ribbed skirt knob and colour channel cap fader.
- `npm start` runs the desktop app from source.

## Music folders (Windows and Linux)
Add folders on the Music folders page. They are scanned each time the app opens (there is a switch for that) and whenever you press Scan now. Folders inside them are included.

## Opening files by double-click
Windows: Settings > Apps > Default apps > Infinity Player, then set each file type. Linux: right-click a song > Open With > Infinity Player > always use.
Plays MP3, M4A, AAC, FLAC, WAV, OGG and Opus directly. WMA, Apple Lossless, AIFF, APE, WavPack, DSD, AC3, DTS and about 20 more are converted on the fly to lossless FLAC by a bundled FFmpeg (LGPL, a separate program; its licences are installed next to it in resources/ffmpeg). MIDI has no recorded sound and copy-protected files can't be read.

## Keys (desktop)
Space play/pause. Ctrl+Right/Left next/previous. Ctrl+Up/Down volume. Ctrl+F search. On a knob or fader: drag, scroll or arrow keys; double-click resets; hold Shift to drag finely.
