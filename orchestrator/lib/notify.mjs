export async function notify(config, state, title, body = "") {
  state.log(`${title}${body ? `: ${String(body).split("\n")[0]}` : ""}`);
}
