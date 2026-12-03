# Routine Tracker

Works right away in local mode (saves in your browser). Add Firebase to sync across devices.

## Use it today

Open index.html, or deploy to GitHub Pages (below).

## Turn on Firebase sync

1. Firebase console: create a project, then add a Web app and copy its config.
2. Paste the config values into CFG at the top of the script in index.html.
3. Authentication > Sign-in method: enable Google.
4. Firestore Database: create a database, then paste firestore.rules into the Rules tab and publish.
5. Authentication > Settings > Authorized domains: add yourusername.github.io

## Deploy on GitHub Pages

1. Create a repo and push index.html (and README.md, firestore.rules).
2. Repo Settings > Pages > Deploy from branch: main, folder: / (root).
3. Open yourusername.github.io/repo-name

The Firebase web config is not a secret. Your data is protected by the Firestore rules.
Do not commit service account keys or admin credentials.
