const fs = require("fs");
const { execSync } = require("child_process");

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

const moduleSourcePattern = /apps\/api\/src\/|apps\/web\/src\/|packages\/shared\/src\//;

if (moduleSourcePattern.test(filePath)) {
  let status = "";
  try {
    status = execSync(
      "git status --porcelain -- .claude/docs/product-spec.md",
      { encoding: "utf8" },
    );
  } catch {
    status = "";
  }

  if (!status.trim()) {
    console.log(
      JSON.stringify({
        systemMessage:
          "Reminder: .claude/docs/product-spec.md has not changed yet this session. If this edit affects module status (built vs planned), update it per .claude/rules/product-spec.md.",
      }),
    );
  }
}
