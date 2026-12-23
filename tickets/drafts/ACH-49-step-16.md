Replacement text for step 16 of ACH-49, used only if its next review fails on steps 15 or 16. It replaces the whole step and wins over step 15 and over every earlier finding and note about what to remove.

16. What is private never gets into that message, and nothing else is cut. Three groups, and the first one that applies decides:

    **a. Always removed, also when it is one of the ticket's own words.**
    - The value of every setting whose name says it is private: it contains KEY, TOKEN, SECRET, PASS, WEBHOOK, HEARTBEAT, PUSH, LOGIN, USER or MAIL. The whole value goes, and each part of it between spaces that has 4 characters or more. When a part is an address, these go instead of its single words: the whole address, its host, a name or password in it, and every path part or query value that has a digit or at least 8 characters (the word `webhooks` stays).
    - Every other address in the settings files, and its host as a whole. Pieces of a host are never removed on their own.
    - What stands behind a private name anywhere in the text: `--token x`, `token=x`, `Bearer x`, and `token: x` when x has 8 characters or more and a digit. The same for key, secret and password.
    - Anything with the shape of a known key (`sk-ant-`, `ghp_` and its relatives, `github_pat_`, `xoxb-` and its relatives), a Discord webhook address, an e-mail address, a path in a home folder, an address of a home network or the tailnet, and a name ending in `.local` or `.ts.net`.
    - This machine's own name, the name of the account it runs under, and the names in `ACHENTIC_PRIVATE_NAMES`.

    **b. Always kept, unless group a removes it.** Project names in every form (title, folder, `owner/name`, the public repository's address from step 17), ticket ids, branch names, commit ids, model names, and the ticket's own words. An owner or a repository name is not private: step 17 gives the helper that address anyway.

    **c. Removed when it looks like a token.** Any other piece of a settings value, split at spaces, quotes and `/ = : ? & @ , ;`, that has 12 or more letters and digits in a row with a digit among them, or is 24 characters or longer. A plain word out of a settings file is never removed.

    A piece is matched whole, never inside a longer word, in capitals or not. Longer pieces are replaced before shorter ones.

    One test holds both directions, built from one sample of all settings files together. Its settings hold a token as a whole value, a token inside a longer value with spaces, a token in a path of an address, a short value behind `--token`, a project titled `Learn Japanese` with its folder and its `owner/name`, and a model name.
    - Every private piece, alone and in a log line such as `GET /api/push/<token> 404`, is gone.
    - These come out unchanged: `LJA-29: Talk is a live voice call in Learn Japanese`, `Study Japanese on an iPhone`, `learn-japanese-anki`, `the main page and its status`, `webhooks and push alerts`, `claude-sonnet-5-6 ran 2 tries`, `The key to a clear screen is space`, `tokens: 12000 in, 300 out`, `GET /api/recent 200 OK`.

    These rules were tried together on 2026-12-23 in a small throwaway script with 23 private samples and 15 plain ones like the above: all private ones were removed and all plain ones came out unchanged.
