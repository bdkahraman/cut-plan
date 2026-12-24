# Thailand 2026

A personal fitness app for your phone. Everything you log stays on the phone. Nothing is sent anywhere.

## Put it online (GitHub Pages, website only)

1. On a computer, sign in to github.com with your **personal** account (not a work one).
2. Click **New repository** and name it, for example `cut-plan`.
3. Set it to **Public** (free accounts need a public repository for Pages). This means anyone who has the link can reach the site, and the files in the repository can be seen by others. Your logged data is not in those files.
4. Click **Create repository**.
5. On the empty repository page, click **uploading an existing file**.
6. Drag in everything **inside** this folder, including the `fonts` and `icons` folders. Then click **Commit changes**.
7. Go to **Settings**, then **Pages**. Under Source choose **Deploy from a branch**.
8. Set Branch to **main** and folder to **/ (root)**, then click **Save**.
9. Wait a minute or two. Your address is `https://USERNAME.github.io/REPO/` (your GitHub username and the repository name).

## Install on your phone

**iPhone**

1. Open your address in **Safari** (it must be Safari).
2. Tap the **Share** button.
3. Tap **Add to Home Screen**, then **Add**.
4. From now on, open the app from the home screen and log there. Data typed into the Safari tab may not show up in the installed app.

**Android**

1. Open your address in Chrome.
2. Open the Chrome menu and tap **Install app** or **Add to Home screen**.

## Update the app

1. In the same repository, click **Add file**, then **Upload files**.
2. Upload the changed files (keep files from `fonts` and `icons` inside those folders) and commit.
3. Wait a minute or two. The app shows the new version the second time you open it after that.

## Back up your data

1. In the app, open the **Guide** tab, then **Your data and backup**.
2. Tap **Export backup** and keep the file somewhere safe.

Deleting the app from the home screen deletes its data, so export a backup first.

## Files

- `index.html`: the app's main page.
- `plan-data.js`: the plan itself.
- `app.js`: how the app works.
- `gym-core.js`: the gym log rules (workouts, previous values, records).
- `gym.js`: the workout logging screen.
- `gym-stats.js`, `gym-stats.css`: gym history, charts and backup.
- `tests/`: automated checks for the gym rules. Not needed by the app.
- `gym.css`: the gym log's styling.
- `manifest.webmanifest`: the app's name, colours and icons for installing.
- `sw.js`: makes the app work offline.
- `fonts/archivo-latin.woff2`: the font.
- `icons/`: the home screen icons.
- `README.md`: this page.
