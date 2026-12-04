# Clipforge AI

A private, free autopilot for your own YouTube channel: it plans the clips, cuts the moment,
writes the title / hook / description / tags, schedules the post and (on full autopilot) makes
the final call.

Your channel lives in your browser, encrypted with your PIN. The host stores nothing about it.

## Links

| Where | URL | Opens for |
| --- | --- | --- |
| Android / any phone | **https://nbarot224459-lab.github.io/Clipforge-ai/** | anyone with the link, PIN locks the data |
| Private (sign-in) | **https://clipforge-ai-p6rdaw.freebuff.site** | only your Freebuff account |

## Private link

**https://clipforge-ai-p6rdaw.freebuff.site**

Open it on any device and sign in with your Freebuff account. Requests without your session get
only a sign-in page — the app itself is never served to anyone else, and the origin sends
`noindex` plus `private, no-store`.

On Android: open the link in Chrome, sign in, set your PIN, then Chrome menu → **Add to Home
screen** for a real app icon.

## Offline copy

If you want a file that runs with no network at all, download **[clipforge.html](clipforge.html)**
and open it from disk. Same app, same PIN; storage works as long as the browser treats the file
as a real page (Chrome on Android sometimes does not — it shows a warning bar when that happens).

### Android

1. Download the file, then open Chrome → **⋮ → Downloads** and tap `clipforge.html`.
   If it opens as text or a blank page, long-press the file → **Open with → Chrome**.
2. If a yellow bar appears saying the browser is not letting Clipforge save, Chrome is
   treating the file as a local document. Open the same file from a web address instead —
   then saving works and Chrome can **Add to Home screen**.

On Android the layout switches to a bottom tab bar with thumb-sized controls.

## Only you

Open **Settings → Only you**, choose a PIN of 4+ characters and press **LOCK THIS APP**.

- Your clips, queue, schedule and decision log are encrypted on that device with AES-GCM and a
  PBKDF2-derived key. With the wrong PIN, nothing can be read.
- The PIN never leaves the browser and there is no reset. Write it down.

## Move to another device

1. On the old device: **Settings → Export backup** → `clipforge-<date>-locked.json`.
2. Copy that file and `clipforge.html` to the new device (email, drive, USB).
3. Open `clipforge.html` there → **Settings → Import backup** → pick the file → enter the PIN.

The backup is encrypted too, so it is safe to send to yourself.

## Posting to YouTube

Scheduling, editing and decisions work out of the box. The actual upload needs a publisher
endpoint that holds your channel's authorisation: **Settings → Connections → Publisher endpoint**.
Until one is set, clips that reach their slot are marked **ready** and wait for you.

## Development

`clipforge.html` is built from the readable source (`index.html`, `styles.css`, `app.js`):

```
npm run build          # app bundle + private Worker (dist/worker.js)
npm run test:worker    # proves the sign-in gate blocks the app
```

The Worker in `worker/index.ts` embeds the app as text and wraps every request in
`auth.wrap(...)`, so there are no public static assets to fetch around the gate. Deploy with
`sites.manifest.json`.
