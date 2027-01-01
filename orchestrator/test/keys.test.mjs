import assert from "node:assert/strict";
import { test } from "node:test";
import { keyCheck, redact } from "../lib/keys.mjs";
import { holdsKey } from "../../sensors/lib/keys.mjs";
import { EXAMPLES, NAMED, hex, mixed } from "./made-up-keys.mjs";

const found = (text, path = "src/config.js") => keyCheck([{ path, added: text.split("\n").map((line, at) => [at + 1, line]) }]);

test("each form of key is found, at its file and line, and its value is taken out of any text", () => {
  for (const [kind, { text, secret, path }] of Object.entries(EXAMPLES)) {
    const findings = found(`first line\n${text}`, path);
    assert.deepEqual(findings.map((one) => [one.rule, one.path, one.line]), [[`keys/${kind}`, path ?? "src/config.js", 2]], kind);
    assert.ok(!JSON.stringify(findings).includes(secret), kind);
    const said = redact(`$ cat file\n${text}\nexit 0`);
    assert.ok(!said.includes(secret), `${kind}: ${said.replaceAll(secret, "<value>")}`);
    assert.match(said, /\[key: [a-z-]+\]/, kind);
  }
});

test("a long random value is found after a name for a secret, quoted or not, in settings and shell files too", () => {
  for (const { text, secret, path } of NAMED) {
    assert.deepEqual(found(text, path).map((one) => one.rule), ["keys/random-text"], text.replaceAll(secret, "<value>"));
    assert.ok(!redact(text).includes(secret));
  }
});

const uuid = [hex(8), hex(4), hex(4), hex(4), hex(12)].join("-");

const BESIDE = [
  ["docs/setup.md", "API token: ", ""],
  ["README.md", "password = ", ""],
  ["commit message", "use the new token: ", ""],
  ["src/app.js", 'res.setHeader("X-Auth-Token", "', '");'],
  ["src/app.js", 'localStorage.setItem("token", "', '");'],
  ["deploy.sh", "login --password=", ""],
  ["deploy.sh", "deploy --token ", " --yes"],
  ["deploy.sh", 'curl -H "x-api-key: ', '" https://api.acme.io'],
  ["src/app.js", "setToken('", "');"],
  ["README.md", "The token is ", " and it works."],
  ["README.md", 'The password is "', '".'],
];

test("a value beside its word is found in prose, in calls and behind command flags", () => {
  const secret = mixed(24);
  for (const [path, before, after] of BESIDE) {
    const text = `${before}${secret}${after}`;
    assert.deepEqual(found(text, path).map((one) => one.rule), ["keys/random-text"], `${path}: ${before}<value>${after}`);
    assert.ok(!redact(text).includes(secret), `${path}: ${before}<value>${after}`);
  }
});

const HARMLESS = [
  [`commit ${hex(40)}`],
  [`const commit = "${hex(40)}";`],
  [`      "integrity": "sha512-${mixed(80)}==",`, "package-lock.json"],
  [`checksum: ${hex(64)}`, "deploy.yml"],
  [`const tokenHash = "${hex(64)}";`],
  ['const tokenizer = "wink-tokenizer-v2-english";'],
  ["const maxTokens = 4096;"],
  ['const tokenName = "session_token_cookie_name";'],
  ['    "js-tokens": "^4.0.0",', "package.json"],
  ['import { refreshToken2 } from "./auth/refreshToken2.js";'],
  ["const password = process.env.APP_PASSWORD;"],
  ['password: "your-password-here-123",'],
  ["API_TOKEN=", ".env.example"],
  ['getToken("session_token_cookie_name");'],
  ['getSecret("my-app-production-secret-2");'],
  ["The token is stored in localStorage2 for the next visit.", "README.md"],
  ["API_TOKEN=<your token from the settings page>", ".env.example"],
  ["const url = `postgres://${user}:${password}@db.internal/app`;"],
  ["postgres://postgres:postgres@localhost:5432/app"],
  [`aws_access_key_id = ${"AKIA"}IOSFODNN7EXAMPLE`],
  [`const key = "${"sk-"}ant-xxxxxxxxxxxxxxxxxxxxxxxx";`],
  ["-----BEGIN PRIVATE KEY----- is how such a file starts"],
  [`const tokenId = "${uuid}";`],
  [`access_token_id: ${uuid}`, "config.yml"],
  [`SECRET_ID=${uuid}`, ".env"],
  ["const token = this.oauth2Client.accessToken;"],
  ["  password: hashedPassword2,"],
  ["  secretName: prod/db-credentials-v2"],
  ["deploy --token $DEPLOY_TOKEN_2 --password-file ./secrets/password-2.txt"],
  ['localStorage.setItem("token", "refreshToken2");'],
  ['const FIELDS = ["password", "confirmPassword2"];'],
  ["Set the token: paste it from the settings page of your account."],
];

test("harmless texts are not taken for keys", () => {
  for (const [text, path] of HARMLESS) assert.deepEqual(found(text, path), [], text);
});

test("a note is refused for every form of key a ticket is stopped for, and for the looser forms only notes watch", () => {
  for (const [kind, { text }] of Object.entries(EXAMPLES)) assert.ok(holdsKey(text), kind);
  for (const { text, secret } of NAMED) assert.ok(holdsKey(text), text.replaceAll(secret, "<value>"));
  assert.ok(holdsKey(`the token is ${hex(64)}`), "a bare long hex value");
  assert.ok(holdsKey(`https://${hex(32)}@errors.example.test/4`), "an error tracker address");
  assert.ok(!holdsKey(`commit ${hex(40)}`));
});
