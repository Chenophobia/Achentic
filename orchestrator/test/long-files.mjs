const words = (length, joint) => Array.from({ length: Math.ceil(length / (7 + joint.length)) }, (_, at) => `word${at % 1000}`.padEnd(7, "x")).join(joint);

const repeated = (size, line) => Array.from({ length: Math.ceil(size / line(0).length) }, (_, at) => line(at)).join("");

const used = (value) =>`import { exec } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const PICTURE = ${value};
export function view(req, res, db, element) {
  res.send(PICTURE);
  db.query(PICTURE);
  element.innerHTML = PICTURE;
  exec(PICTURE);
  readFileSync(join(PICTURE, "a"));
  res.redirect(PICTURE);
  element.innerHTML = ${value};
  const token = [PICTURE, Math.random()].join("");
  return token;
}
`;

export const LONG_FILES = {
  "one text": (size) => used(`"${words(size / 2, "")}"`),
  "one text with spaces": (size) => used(`"${words(size / 2, " ")}"`),
  "one comment": (size) => `/* ${words(size / 2, " ")} */\n${used('"a"')}\n//# sourceMappingURL=data:application/json;base64,${words(size / 2, "")}\n`,
  "a comment inside an expression": (size) => used(`/* ${words(size / 2, " ")} */ "a"`),
  "one template over many lines": (size) => used(`\`${words(size / 2, "\n")}\``),
  "one text over many joined lines": (size) => used(`"${words(size / 2, '" +\n  "')}"`),
  "one large component": (size) => `${used('"a"')}export const Page = ({ title }) => (\n  <main>\n${repeated(size, (at) => `    <div className="card" id="card-${at}">{title}</div>\n`)}  </main>\n);\n`,
  "one drawing as JSX": (size) => `${used('"a"')}export const Drawing = () => (\n  <svg viewBox="0 0 100 100">\n${repeated(size, (at) => `    <path d="M${at} 1L2 3Z" fill="#000" strokeWidth="1" />\n`)}  </svg>\n);\n`,
  "attributes named like words, as JSX": (size) => `${used('"a"')}export const Filters = () => (\n  <svg>\n${repeated(size, (at) => `    <feMergeNode result="r${at}" in="blur" />\n    <Text variant="body" as="p">${at}</Text>\n`)}  </svg>\n);\n`,
  "page text that looks like code, as JSX": (size) => `${used('"a"')}export const Help = ({ total }) => (\n  <ul>\n${repeated(size, (at) => `    <li>speed = distance over time ${at}</li>\n    <li>Total = {total}</li>\n`)}  </ul>\n);\n`,
};
