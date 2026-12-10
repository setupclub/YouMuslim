# YouMuslim — Admin Guide

## Admin login (shudhu owner)
1. App open koro → niche **More** tab.
2. Menu er ekdom niche choto lekha ache: `YouMuslim · Prayer times by Aladhan …` — eta **5 bar tap** koro.
3. **Owner Admin Login** screen asbe → GitHub token paste koro → **Log in**.
4. Kaj sheshe **Log out** koro (token shudhu oi phone ei save thake).

## GitHub token banano (ekbar)
1. github.com e `setupclub` account e login.
2. Profile photo → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
3. Resource owner: `setupclub`. Repository access: **Only select repositories** → `YouMuslim`.
4. Permissions → Repository permissions → **Contents: Read and write**.
5. Generate → `github_pat_…` token copy kore nirapod jaygay rakho. Expire hole notun token banate hobe.

**Token ta password er moto — karo sathe share korbe na, app/zip/GitHub file er moddhe rakhbe na.**

## Donate box
Admin panel → **Manual Edit & Paste** → **Donate Box (Activate)**: tick → title, text, link, button text, photo → **Publish Manual Changes Live**.
Bondho korte: tick uthiye abar Publish. Home e Verse of the Day er niche dekhabe.

## Verse of the Day
Protidin nijei notun ayat ase. Admin panel e **Custom Verse** on korle oi verse-i thakbe (daily change bondho), off korle abar daily change hobe.

## Normal user
Normal user der kono login ba account create korar option nei. GitHub e `YouMuslim` repo te write access chara keu publish korte parbe na.

## Mone rakhbe
- `setupclub/YouMuslim` repo **public** rakhte hobe, na hole user ra admin er content dekhte pabe na.
- Publish er por user der phone e dekhate koyek minute lagte pare.
- Repo te `content.json` file tai admin er sob content. Eta delete ba overwrite koro na.
