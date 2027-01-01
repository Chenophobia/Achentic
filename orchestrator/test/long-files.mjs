const words = (length, joint) => Array.from({ length: Math.ceil(length / (7 + joint.length)) }, (_, at) => `word${at % 1000}`.padEnd(7, "x")).join(joint);

const used = (value) => `import { exec } from "node:child_process";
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
};
