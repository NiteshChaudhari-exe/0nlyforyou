import { cpSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "..", "dist");
const files = ["birthday.html", "index.html", "rose.html"];
const directories = ["assets", "src"];
const gardenBundle = ["her-garden", "dist-single"];

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

for (const file of files) {
  cpSync(path.join(root, "..", file), path.join(output, file));
}

for (const directory of directories) {
  cpSync(path.join(root, "..", directory), path.join(output, directory), { recursive: true });
}

cpSync(
  path.join(root, "..", ...gardenBundle),
  path.join(output, ...gardenBundle),
  { recursive: true }
);
