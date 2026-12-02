const { spawnSync } = require("node:child_process");
const path = require("node:path");

// Force this Expo app to use its own legacy ESLint config instead of a flat
// config in the parent Ridey workspace.
process.env.ESLINT_USE_FLAT_CONFIG = "false";

const eslintPackage = require.resolve("eslint/package.json");
const eslintBin = path.join(path.dirname(eslintPackage), "bin", "eslint.js");
const files = process.argv.slice(2);
if (files.length === 0) {
  files.push("app", "components", "constants", "context", "lib", "store", "types");
}

const result = spawnSync(process.execPath, [eslintBin, ...files], {
  env: process.env,
  stdio: "inherit",
});

process.exit(result.status ?? 1);
