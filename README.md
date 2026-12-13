# Free Drop: auto-updating free games site

Files
- index.html: the neon website
- games.json: the list the website shows (the robot rewrites this)
- manual.json: games you add by hand (Steam free weekends, Xbox)
- scripts/update.mjs: fetches Epic and Steam free games
- .github/workflows/update.yml: runs the script every 3 hours

Setup
1. GitHub: New repository named free-drop, set to Public.
2. Add all these files (see the steps in the chat).
3. Settings > Actions > General > Workflow permissions > Read and write permissions > Save.
4. Settings > Pages > Source: Deploy from a branch > main / (root) > Save.
5. Actions tab > Update free games > Run workflow.
6. Your site: https://YOUR-USERNAME.github.io/free-drop/

Add a game by hand: open manual.json on GitHub, press the pencil icon, copy one line, change it, Commit.
Fields: t title, s store (Epic, Steam or Xbox), k keep or play, e end time in UTC, n note, u link.
