const fs = require("fs");

let input = "";
try {
  input = fs.readFileSync(0, "utf8");
} catch {
  input = "";
}

let filePath = "";
try {
  filePath = JSON.parse(input).tool_input?.file_path || "";
} catch {
  filePath = "";
}

function block(reason) {
  console.error(reason);
  process.exit(2);
}

if (!/\.test\.ts$/.test(filePath)) {
  block(
    `test-coverage: blocked — this agent may only create or edit "**/*.test.ts" files, got "${filePath}".`,
  );
}

process.exit(0);
