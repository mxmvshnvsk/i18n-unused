const fs = require("fs");
const path = require("path");

const distDir = path.resolve(__dirname, "..", "dist");

function fixExtensionsInDir(dir) {
  if (!fs.existsSync(dir)) return;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      fixExtensionsInDir(fullPath);
    } else if (entry.name.endsWith(".d.ts")) {
      const content = fs.readFileSync(fullPath, "utf8");
      const updated = content.replace(
        /(from\s+["'])(\.\.?\/[^"']+)(["'])/g,
        (match, prefix, specifier, suffix) => {
          if (specifier.endsWith(".js")) return match;
          const resolved = path.resolve(dir, specifier);
          if (fs.existsSync(`${resolved}.d.ts`)) {
            return `${prefix}${specifier}.js${suffix}`;
          }
          if (fs.existsSync(path.join(resolved, "index.d.ts"))) {
            return `${prefix}${specifier}/index.js${suffix}`;
          }
          return match;
        },
      );
      if (updated !== content) {
        fs.writeFileSync(fullPath, updated, "utf8");
      }
    }
  }
}

fixExtensionsInDir(distDir);
