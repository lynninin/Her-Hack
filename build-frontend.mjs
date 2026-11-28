import { cp, mkdir, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const output = join(root, "dist");
const publicPaths = [
  "index.html",
  "style.css",
  "assets",
  "forest",
  "js",
  "project/index.html",
  "project/src",
  "project/animations",
];

await rm(output, { recursive: true, force: true });
await mkdir(join(output, "project"), { recursive: true });
await Promise.all(publicPaths.map(path =>
  cp(join(root, path), join(output, path), {
    recursive: true,
    filter: (source) => basename(source) !== ".DS_Store",
  })
));
