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
    "security-auditor: blocked — shell-chaining/substitution is not allowed (only a single read-only git command).",
  );
}

const allowed = /^\s*git\s+(status|diff|log|show|blame|ls-files)\b/;

if (!allowed.test(command)) {
  block(
    "security-auditor: blocked — this agent may only run read-only git inspection (git status, diff, log, show, blame, ls-files). No other Bash commands are permitted.",
  );
}

process.exit(0);
