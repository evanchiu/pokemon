/**
 * Cached PokeAPI access for the build scripts. Raw responses are kept in
 * data/dex-box-planner/raw/ (gitignored), so re-running is cheap and works offline once the
 * cache is warm. Delete data/dex-box-planner/raw/ to refetch.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const RAW_DIR = path.join(ROOT, "data", "dex-box-planner", "raw");
const API = "https://pokeapi.co/api/v2";
const USER_AGENT = "Mozilla/5.0 (compatible; build-dist/1.0)";

async function fetchWithRetry(url, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return res;
    } catch (err) {
      if (attempt >= attempts) throw new Error(`${url}: ${err.message}`);
    }
  }
}

/** GET an API path, reading from / writing to data/dex-box-planner/raw/<path>.json. */
export async function cachedJson(apiPath) {
  await mkdir(RAW_DIR, { recursive: true });
  const file = path.join(RAW_DIR, `${apiPath.replaceAll("/", "_")}.json`);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    const data = await (await fetchWithRetry(`${API}/${apiPath}`)).json();
    await writeFile(file, JSON.stringify(data));
    return data;
  }
}

/** Run fn over items with at most `limit` in flight. */
export async function pool(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

/** The numeric id at the end of a PokeAPI resource URL. */
export const idFromUrl = (url) => Number(url.split("/").at(-2));
