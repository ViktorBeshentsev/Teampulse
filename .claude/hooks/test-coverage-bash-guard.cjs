const fs = require("fs");

let input = "";
try {
  input = fs.readFileSync(0, "utf8");
} catch {
  input = "";
}

let command = "";
try {
  command = JSON.parse(input).tool_input?.command || "";
} catch {
  command = "";
}

function block(reason) {
  console.error(reason);
  process.exit(2);
}

if (/[;&|`]|\$\(/.test(command)) {
  block(
    "test-coverage: blocked — shell-chaining/substitution is not allowed (run one plain command at a time).",
  );
}

if (/>{1,2}|(^|\s)sed\s+-i|(^|\s)tee\b|(^|\s)dd\s/.test(command)) {
  block(
    "test-coverage: blocked — this agent must not write files via the shell. Use the Edit/Write tool, which is restricted to \"**/*.test.ts\".",
  );
}

process.exit(0);
