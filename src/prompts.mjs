import { fileURLToPath } from "node:url";
import { textOf } from "./agents.mjs";
import { featureNote, screenPath } from "./features.mjs";
import { shortWords } from "./tldr.mjs";
import { isReleaseKind, RELEASE_KINDS } from "../page/releases.mjs";
import { roundWords } from "../page/tickets.mjs";

const numbersGuide = fileURLToPath(new URL("../agents/numbers.md", import.meta.url));
const ports = (port) => `Use only the ports ${port} to ${port + 8} for servers you start. PORT is set to ${port}.${process.platform === "win32" ? " This is Windows: in PowerShell, start npm and npx as npm.cmd and npx.cmd." : ""}`;
const browser = (port, sizes) => [
  `A browser stands ready for everything that is seen on a screen. Browsers you start yourself do not work here. Use it with curl at http://127.0.0.1:${port}/look, sending JSON:`,
  `{"url": "http://127.0.0.1:<port>/", "size": "390x844", "do": [{"click": "text or CSS selector"}, {"type": ["CSS selector", "words"]}, {"press": "Enter"}, {"wait": 500}]}`,
  "It answers with the page's text, its errors, whether it scrolls sideways, and the path of a picture, which you can open with Read. Leave url out to go on with the same page.",
  sizes,
].filter(Boolean).join("\n");

const kinds = new Intl.ListFormat("en", { type: "disjunction" }).format(RELEASE_KINDS.map(([kind]) => kind));
export const builderFirst = (one, { port, look }) => [textOf("builder").replace("agents/numbers.md", () => numbersGuide).replace("__RELEASE_KINDS__", kinds), `## The request (${one.id})\n\n${one.text}`, ports(port), look && browser(look, "Look at a phone size and a computer size.")].filter(Boolean).join("\n\n");

export const builderFiles = "Keep your tools and scratch files in TEMP on Windows or TMPDIR elsewhere. For each new file that belongs to the change, list its exact project-relative path with forward slashes in save-files.txt in that temporary folder, one file per line in UTF-8, even if you stage it yourself. Achentic can stage and save those files for you. It lists anything it skips in save-notices.txt in the same folder.";

const removal = (one) => one.removed ? `\nREMOVED: ${one.removed}` : "";
export const builderAgain = (feedback, one) => `${feedback}\n\nRepair this at its cause, run the check that failed once more, and commit. End with the same form as before. Keep the whole ticket's title and TLDR unless what the owner will notice has changed.\nTitle: ${one.title}\nTLDR: ${one.builtTldr ?? one.tldr ?? ""}${removal(one)}`;

export const builderNudge = "There is no commit from you yet. If a helper is still working, wait for it here. Finish the work, commit it, and end with the form. If nothing has to change, say why under DONE.";

export const builderClash = (files) => `The main branch was merged into your branch, and these files clashed: ${files.join(", ")}. Keep any resolutions already made and resolve any remaining clashes so that both changes keep working. Run the tests that cover them, and commit.`;

export const checkerFirst = (one, { port, look, base, summary }) => [
  textOf("checker"),
  `## The request (${one.id})\n\n${one.text}`,
  `The change is everything between ${base} and HEAD: git diff ${base} HEAD`,
  summary && `The builder says:\n${summary}`,
  one.builderPlain && `The builder's PLAIN line: ${one.builderPlain}`,
  (one.builtTldr ?? one.tldr) && `The ticket's TLDR: ${one.builtTldr ?? one.tldr}`,
  `KIND: ${one.kind ?? "improved"}${removal(one)}`,
  ports(port),
  look && browser(look),
].filter(Boolean).join("\n\n");

export const checkerAgain = (one) => `The builder repaired it. Look only at the fix and what it touches: git diff ${one.checkedAt} HEAD. End with the same form. The ticket's TLDR: ${one.builtTldr ?? one.tldr ?? ""}\nKIND: ${one.kind ?? "improved"}${removal(one)}${one.builderPlain ? `\nThe builder's PLAIN line: ${one.builderPlain}` : ""}`;

export const checkerTime = (minutes, deep) => `This round has ${minutes} minutes of checking time in total. Achentic stops your work when the time is up and gives you 2 minutes to decide from what you have seen.${deep ? " This change touches something delicate. Try the relevant behavior first. Where it applies, confirm that signed-out users and users without permission are denied and that invalid input is handled safely." : ""}`;

export const checkerDecide = (deep) => `Time is up. Use the next 2 minutes only to give your verdict in the same form, based on what you have already seen. Start nothing new. Under CHECKED, say what you did not try. A skipped check alone is no reason to send the work back.${deep ? " If you did not try the delicate behavior, give VERDICT: FAIL and say so." : ""}`;

export const checkerRelease = (one, { port, look }) => [
  textOf("checker"),
  `## These small changes go live together\n\nEach went in without a second look. Try each one in the running app, and that they work together.\n\n${one.text}`,
  "To record a missing removal, use REMOVED: ABC-1 | what is gone, using the ticket number. Give one line per ticket that needs it.",
  `The change is everything between ${one.from} and HEAD: git diff ${one.from} HEAD`,
  ports(port),
  look && browser(look),
].filter(Boolean).join("\n\n");

const field = (text, name) => new RegExp(`^[*_ \\t]*${name}[*_]*:[*_]*[ \\t]*([^\\n]*(?:\\n(?![*_ \\t]*(?:TITLE|KIND|TLDR|REMOVED|DONE|NOT CHECKED|CHECKED|REMARKS|VERDICT|PROBLEM|CHANGED|FEATURE|SCREEN|PLAIN|BUILDER PLAIN)[*_]*:)[^\\n]*)*)`, "m").exec(text)?.[1].trim();
const removedWords = (text) => {
  const words = field(text, "REMOVED")?.split("\n", 1)[0];
  return /^"?none"?\.?$/i.test(words ?? "") ? undefined : shortWords(words, 1);
};

export function builderSaid(text) {
  const [name, point] = field(text, "FEATURE")?.split("\n", 1)[0].split("|", 2) ?? [];
  const feature = featureNote({ name, point });
  const screen = screenPath(field(text, "SCREEN")?.split("\n", 1)[0].trim());
  const open = field(text, "NOT CHECKED");
  const done = field(text, "DONE") || text.trim().slice(-600);
  const tldr = shortWords(field(text, "TLDR"));
  const line = field(text, "PLAIN")?.split("\n", 1)[0];
  const plain = roundWords(line);
  const changed = /^yes\.?$/i.test(field(text, "CHANGED") ?? "");
  const kind = field(text, "KIND")?.toLowerCase().match(/^[_*]*([a-z]+)/)?.[1];
  const removed = removedWords(text);
  return {
    title: field(text, "TITLE")?.split("\n", 1)[0].trimEnd().slice(0, 80),
    kind: isReleaseKind(kind) ? kind : undefined,
    summary: open && !/^"?nothing"?\.?$/i.test(open) ? `${done}\n\nNot checked: ${open}` : done,
    ...(tldr && { tldr }),
    ...(removed && { removed }),
    ...(plain && { plain }),
    ...(line && !plain && { plainDraft: line }),
    ...(changed && { changed }),
    ...(feature && { feature }),
    ...(screen && { screen }),
  };
}

export function checkerSaid(text) {
  const verdict = field(text, "VERDICT")?.match(/^(PASS|FAIL)\.?$/)?.[1];
  const remarks = field(text, "REMARKS");
  const tldr = shortWords(field(text, "TLDR"));
  const line = field(text, "PLAIN")?.split("\n", 1)[0];
  const rewrite = field(text, "BUILDER PLAIN")?.split("\n", 1)[0];
  const plain = roundWords(line);
  const builderPlain = roundWords(rewrite);
  const removed = removedWords(text);
  return {
    verdict,
    checked: field(text, "CHECKED") ?? "",
    remarks: remarks && !/^"?none"?\.?$/i.test(remarks) ? remarks : undefined,
    problem: field(text, "PROBLEM") || text.trim().slice(-1500),
    ...(tldr && { tldr }),
    ...(removed && { removed }),
    ...(plain && { plain }),
    ...(line && !plain && { plainDraft: line.trim() }),
    ...(builderPlain && { builderPlain }),
  };
}

export const releaseRemovals = (text) => Object.fromEntries(
  [...text.matchAll(/^[*_ \t]*REMOVED[*_]*:[*_ \t]*([A-Z]+-\d+)\s*\|([^\r\n]+)/gm)]
    .map(([, id, words]) => [id, shortWords(words, 1)]));
