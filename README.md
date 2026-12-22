# Starship Flight 16 · Sky Guide

Live Google Sky Map–style web app and offline PWA to track **Starship Flight 16 (Ship 43)** over **Okacuito River Camp, Namibia** (`-18.0366°, 20.8426°`, 1,051 m, CAT / UTC+2).

**Live App:** https://gideon512.github.io/starship-sky/

## Features
- **Phone-aimed Sky View:** Uses device compass and tilt (with iOS `DeviceOrientationEvent.requestPermission()` support, Android `deviceorientationabsolute`, compass calibration offset, and touch-drag fallback).
- **Real Reference Stars:** Computes bright southern & equatorial stars live for the observer's location and time so observers can verify compass alignment.
- **Predicted Pass Arc & Off-Screen Guide Arrow:** Draws sunlit (gold) vs Earth-shadowed (dashed purple) segments, Rise/Eclipse/Max/Set markers, and a directional arrow when Starship is outside the screen.
- **Pass Preview Scrubber:** Practice aiming during the day before the evening pass.
- **Upcoming Passes (CAT / UTC+2):** Lists pass times, directions, max elevation, and sunlit/shadow visibility relative to Ship 43's planned deorbit (~20:49 CAT on 22 Dec 2026).
- **Real Published Orbital Elements:** Bundled with CelesTrak Supplemental GP (`STARLINK-G31-3 SINGLE`, `2026-292B`, SpaceX post-deployment state vector, epoch `2026-12-21 22:15:53 UTC`), plus live CelesTrak refresh and manual TLE paste.
- **Shareable & Offline-Ready:** Built-in offline QR code, Web Share button, red night-vision mode, and PWA Service Worker.
