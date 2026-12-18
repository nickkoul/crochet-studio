import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { store } from "./revisions.js";

// Each stdio server has its own process. Publish only active work and brief
// failures in the shared library, without changing any saved revision.
export const jobs = join(store, ".activity");

export async function withActivity(title, render) {
  const id = randomUUID();
  const file = join(jobs, id + ".json");
  await mkdir(jobs, { recursive: true });
  let pending = Promise.resolve();
  let step = "Preparing preview";
  function publish(failed = false) {
    const data = JSON.stringify({ title, step, failed, time: Date.now() });
    pending = pending
      .then(async () => {
        await writeFile(file + ".tmp", data);
        await rename(file + ".tmp", file);
      })
      .catch((error) => console.error("Could not publish preview status", error));
    return pending;
  }
  await publish();
  const heartbeat = setInterval(() => publish(), 5000);
  heartbeat.unref();
  try {
    const record = await render(async (message) => {
      step = message;
      await publish();
    });
    clearInterval(heartbeat);
    await pending;
    await rm(file, { force: true }).catch(console.error);
    return record;
  } catch (error) {
    clearInterval(heartbeat);
    step = "Preview failed. Check ChatGPT for details.";
    await publish(true);
    throw error;
  }
}

export async function activeJobs() {
  const result = [];
  for (const name of await readdir(jobs)) {
    if (!name.endsWith(".json")) continue;
    const file = join(jobs, name);
    try {
      const { title, step, failed, time } = JSON.parse(await readFile(file, "utf8"));
      if (Date.now() - time < (failed ? 10000 : 30000)) result.push({ title, step, failed });
      else if (Date.now() - time > 86400000) await rm(file, { force: true });
    } catch (error) {
      if (error.code !== "ENOENT") console.error(error);
    }
  }
  return result.sort((a, b) => Number(a.failed) - Number(b.failed));
}
