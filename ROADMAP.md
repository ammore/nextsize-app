# Next Size — Future Ideas & Roadmap

Living list of features, polish items, and technical improvements to tackle next.

## Overview & Visualizations

- [ ] **Visual Summary Overview for Gaps & Inventory**
  - Replace/augment long scrolling lists with an at-a-glance summary so you can immediately see readiness across kids and sizes without scrolling through dozens of rows.
  - Ideas to explore:
    - **Size readiness cards / progress bars** per child (e.g. `3T: 90% ready`, `4T: 60% ready — 6 needed`, `5T: 20% ready`) where tapping a size filters the detail list below.
    - **Compact Size × Category matrix / heatmap** (green = covered, amber = partial, red = missing) for instant visual scanning.
    - **Inventory summary header** (total items, breakdown by size/category, % photographed, quick size/category filter chips).

## Media & AI Logging

- [ ] **Video Scrub & Frame Capture (Photo Matching Phase 2)**
  - Pick or record a short video of a clothing pile, scrub through it (`expo-video` + `expo-video-thumbnails`), and tap **Grab Frame** for each piece.
  - Feed grabbed frames directly into the existing `PhotoMatchModal` AI matcher (extracting still JPEGs on-device so raw video is never uploaded to S3).
- [ ] **Full Video-to-Inventory AI Extraction (Phase 3)**
  - Record one continuous video holding up each piece (casually narrating or flashing the tag).
  - Have Gemini multimodal inspect video + audio together to extract item details (type, size, brand, condition, notes) *and* pick the best frame timestamp for each item's photo in a single pass — eliminating separate voice transcription + photo matching.
- [ ] **Full-screen photo viewer** — tap an item's thumbnail in Inventory to view the full photo.
- [ ] **Multiple photos per item** *(optional)* — add an `item_photo` table if front + size-tag/flaw photos become useful.

## iOS & App Polish

- [ ] **Update Xcode / iOS SDK before Feb 2027 App Store Connect deadline** *(priority)*
  - Apple flagged Build 15's iOS SDK as expiring in February.
  - Update the EAS iOS build image in `eas.json` (e.g. `ios.image` to latest Xcode / iOS SDK supported by EAS) and check whether Expo SDK / React Native needs an upgrade (`npx expo install --fix`) for full compatibility.
  - Verify cleanly with local `Xcode 26.2` before submitting the next TestFlight build.
- [ ] **Audit remaining screens on iOS** — check Staples, Settings, and modals for spacing, keyboard avoidance, and dark/light text contrast.

## Analytics & Observability

- [ ] **Install PostHog SDK (`posthog-react-native`)**
  - Configure `PostHogProvider` in `app/_layout.tsx` with `EXPO_PUBLIC_POSTHOG_API_KEY` and `EXPO_PUBLIC_POSTHOG_HOST` (in `.env.local` + `eas.json` / EAS env vars).
  - Identify users on sign-in (`posthog.identify`) and reset on sign-out (`posthog.reset`).
  - Track core product events: screen views, `item_logged`, `voice_log_parsed`, `voice_log_saved`, `photo_match_started`, `photo_match_saved`, and `gap_item_tapped`.
  - Optionally explore PostHog feature flags (to replace/back `constants/flags.ts`) and mobile session replay.

## Code Quality & Maintenance

- [ ] **Shared client cache (TanStack Query)** — keep Inventory, Gaps, and Shopping List automatically in sync when items are added/edited/deleted.
- [ ] **API validation & CI** — add Zod request schemas on Hono endpoints (`api/src/app.ts`) and a GitHub Actions workflow running `tsc` + Jest unit tests.
- [ ] **Cleanup legacy files** — remove unused `vercel.json` and update `tests/e2e/` helpers off `@supabase/supabase-js` to Better Auth / Neon.
- [ ] **Mac mini self-hosting** — deploy `api/Dockerfile` + static web build when the Mac mini is ready.
