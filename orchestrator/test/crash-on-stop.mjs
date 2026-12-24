import { isMainThread, parentPort } from "node:worker_threads";

if (!isMainThread) {
  parentPort.once("message", () => {
    throw new Error("stand-in error of the worker's own");
  });
}
