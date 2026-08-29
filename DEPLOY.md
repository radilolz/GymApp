# Getting it on the phone, and keeping it updated

GymApp is a static site, so hosting is free and there is nothing to maintain.
GitHub Pages is the path below. Do part 1 once; after that publishing an update is one command.

## 1. Publish the site (once)

The repo is already initialised and committed locally. Create the remote and push:

1. Create an empty repo at https://github.com/new - name it `GymApp`, **Public**, and do not add
   a README or .gitignore. (GitHub Pages needs a public repo on the free plan. Nothing private
   is in there: your training data never leaves the phone.)
2. Connect and push:

```bash
git remote add origin https://github.com/<your-username>/GymApp.git
```

```bash
git push -u origin main
```

3. In the repo: **Settings -> Pages -> Build and deployment**, Source = *Deploy from a branch*,
   Branch = `main`, folder = `/ (root)`, **Save**.
4. Wait about a minute. The site appears at:

       https://<your-username>.github.io/GymApp/

## 2. Install it on the phone (once)

Chrome hides two different things behind similar wording, and only one of them gives a real app:

| What you get              | How it launches                    |
|---------------------------|------------------------------------|
| **Shortcut** / *Add to Home screen* | opens in a Chrome tab, address bar and all |
| **Install app** (a WebAPK)          | own icon in the app drawer, full screen, no browser |

So:

1. Open the site URL in **Chrome on Android** - typed or from a link, *not* from an existing
   home-screen shortcut.
2. Tap the blue **Install** banner at the top of the app (or **Settings -> App -> Install app**).
   That button appears only when Chrome has confirmed a real install is possible, so following
   it cannot land you with a shortcut by mistake.
   Chrome's own ⋮ menu -> **Install app** does the same thing.
3. Delete any earlier shortcut icon - it is a bookmark and will keep opening the browser.
4. Launch from the new icon. Full screen, no address bar, works in airplane mode.
   **Settings -> App** confirms it: *"Running as an installed app"*.

Installing matters for more than looks: an installed app is the version Chrome grants durable
storage to. Both open the same underlying storage, so a shortcut's data carries over.

If no install option appears anywhere, Chrome has not accepted the site as installable yet -
reload the page once (the service worker must be active), and make sure you are on the
`https://` address rather than a shortcut.

## 3. Publish an update (every time)

Edit the files on the PC, check the change locally, then:

```bash
python tools/release.py "what changed"
```

That stamps `sw.js` with a hash of the app shell, commits everything, and pushes.
GitHub Pages rebuilds in under a minute.

On the phone: open the app. It checks for a new version on every launch and when it returns to
the foreground, downloads it in the background, and swaps to it - you will see a brief
"Update downloaded - restarting" if it swaps while you are looking. If the phone was offline
when you opened it, the update lands the next time.

Nothing is ever lost across updates: the training log lives in a database that deploys do not touch.

To test before publishing:

```bash
python -m http.server 8123
```

## 4. Where the data lives

Entries are stored in **IndexedDB inside the app's own storage on the phone**. No server, no
account, no network - the app works fully offline and nothing is uploaded anywhere.

It is tiny. One entry is about 130 bytes, so:

| Training history          | Entries | Size    |
|---------------------------|---------|---------|
| 3 sessions/week, 5 lifts  | ~780/yr | ~100 KB |
| Ten years of that         | ~7,800  | ~1 MB   |

Chrome's quota for the origin is measured in gigabytes, so the log will never come close.

**Settings -> Storage** shows the current size and whether the data is protected. The app asks
Chrome for durable storage on every launch; installed PWAs are normally granted it, which means
Android will not evict the data when the phone runs low on space. If it still says unprotected,
tap *Protect from cleanup* after installing to the home screen.

What *would* delete it: uninstalling the app, or clearing Chrome's site data for the domain.
So use **Settings -> Export backup (.json)** occasionally - it saves to Downloads, and
*Restore from backup* reads it back on any phone. **Export spreadsheet (.csv)** gives you the
same data as one flat sheet for Excel.

## Troubleshooting

- **The update did not appear.** Fully close the app (swipe it out of recents) and reopen it
  twice. Check the GitHub *Actions* tab for a failed Pages build.
- **"Add to Home screen" offers a shortcut, not an install.** The page must be served over
  HTTPS with the manifest reachable - use the `github.io` URL, not a local IP.
- **Nothing loads after a bad deploy.** The last working version is still cached on the phone,
  so it keeps running offline; fix and push again.
