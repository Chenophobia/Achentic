import { accessSync, constants, realpathSync } from "node:fs";
import { homedir, platform } from "node:os";
import { basename, delimiter, isAbsolute, join } from "node:path";
import { writeWhole } from "./files.mjs";
import { PROGRAM } from "./supervise.mjs";

const escaped = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export function loginNode(executable = process.execPath, path = process.env.PATH ?? "") {
  const resolved = realpathSync(executable);
  const brew = /^(.*)\/Cellar\/([^/]+)\/[^/]+\/(bin\/node)$/.exec(resolved);
  const stable = path.split(delimiter).filter(isAbsolute).map((folder) => join(folder, basename(executable))).find((file) => {
    if (file === resolved || /\/Cellar\//.test(file)) return false;
    try {
      return realpathSync(file) === resolved;
    } catch {
      return false;
    }
  });
  const node = stable ?? (brew ? join(brew[1], "opt", brew[2], brew[3]) : executable);
  accessSync(node, constants.X_OK);
  return node;
}

export function startAtLogin(what, home) {
  const system = platform();
  const log = join(home, "logs", "output.log");
  const node = loginNode();
  if (system === "darwin") {
    const label = "com.achentic.hub";
    const file = join(homedir(), "Library", "LaunchAgents", `${label}.plist`);
    const words = [node, PROGRAM, what].map((one) => `<string>${escaped(one)}</string>`).join("");
    writeWhole(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array>${words}</array>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${escaped(process.env.PATH)}</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ExitTimeOut</key><integer>60</integer>
<key>StandardOutPath</key><string>${escaped(log)}</string><key>StandardErrorPath</key><string>${escaped(log)}</string>
</dict></plist>
`);
    return `Written to ${file}. Start it now with: launchctl bootstrap gui/$(id -u) ${file}`;
  }
  if (system === "win32") {
    const file = join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "achentic.vbs");
    writeWhole(file, `Set shell = CreateObject("WScript.Shell")\r\nDo\r\n  status = shell.Run("""${node}"" ""${PROGRAM}"" ${what}", 0, True)\r\n  WScript.Sleep 2000\r\nLoop\r\n`);
    return `Written to ${file}. It starts at the next sign-in, or now with a double click on that file.`;
  }
  const file = join(homedir(), ".config", "systemd", "user", "achentic.service");
  writeWhole(file, `[Service]\nExecStart="${node}" "${PROGRAM}" ${what}\nEnvironment="PATH=${process.env.PATH ?? ""}"\nKillMode=mixed\nRestart=always\n\n[Install]\nWantedBy=default.target\n`);
  return `Written to ${file}. Start it now with: systemctl --user enable --now achentic`;
}
