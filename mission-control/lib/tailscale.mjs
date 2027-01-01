import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const PROGRAMS = ["/Applications/Tailscale.app/Contents/MacOS/Tailscale", "tailscale", "/usr/local/bin/tailscale", "/opt/homebrew/bin/tailscale"];

export async function askTailscale(programs = PROGRAMS, wait = 5000) {
  const options = { timeout: wait, killSignal: "SIGKILL", env: { ...process.env, TAILSCALE_BE_CLI: "1" } };
  let failure;
  for (const program of programs) {
    try {
      return JSON.parse((await run(program, ["status", "--json", "--peers=false"], options)).stdout);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      failure = error;
      if (error.killed) break;
    }
  }
  if (failure) throw failure;
}
