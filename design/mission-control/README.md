# The approved look of mission control

Open `index.html` in a browser. Everything in it works and everything in it is made up. Nothing here runs in Achentic.

- `app.js`, `body.html`, `in.css`: the source of that page, easier to read than `index.html`.
- Pictures: `w-` is a wide screen, `l-` a laptop in the light theme, `d-` a laptop in the dark theme, `m-` a phone. `home`, `releases`, `projects`, `words` (one project), `words-features`, `words-hive`, `tickets`, `settings`, `drelease` (the question before a release). `t-home` is Home on a tablet; every other `t-` is an opened ticket in one state, with `-phone` for the phone.
- Tickets, an opened ticket, Settings, the hive (`spread` and `hive` in `app.js`) and the versions on Releases are the newest part. Where they differ from what runs today, the design is right.

The design is written with Tailwind. Mission control is not: take over the look and the measures as plain CSS, without a package and without a build step.

| | Light | Dark |
| --- | --- | --- |
| Page | `#ffffff` | `#0a0a0a` |
| Column and panel | `#f8f8f8` | `#111111` |
| Card | `#ffffff` | `#171717` |
| Line around cards | `#e5e5e5` | `#262626` |
| Pressed or chosen | `#f5f5f5` | `#262626` |
| Text | `#171717` | `#f5f5f5` |
| Quiet text | `#737373` | `#a1a1a1` |

Blue is building, violet checking, green merged or live, amber waits for the owner, red is broken. Colour is a small dot, never a filled label. One black or white button per card at most; all others have a thin line.
