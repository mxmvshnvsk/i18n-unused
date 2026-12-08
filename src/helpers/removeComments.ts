const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "in",
  "instanceof",
  "typeof",
  "void",
  "delete",
  "new",
  "do",
  "else",
  "yield",
  "await",
  "of",
]);

type LastTokenKind = "none" | "expr-end" | "operator" | "keyword-before-regex";

const isIdentStart = (ch: string): boolean => /[a-zA-Z_$]/.test(ch);
const isIdentPart = (ch: string): boolean => /[a-zA-Z0-9_$]/.test(ch);
const isDigit = (ch: string): boolean => ch >= "0" && ch <= "9";
const isWhitespace = (ch: string): boolean =>
  ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

/**
 * Strip JS/TS single-line (`//`), block (`/* ... *\/`), and HTML (`<!-- ... -->`)
 * comments while preserving string literals, template literals (including
 * nested `${...}` expressions), and regular expression literals.
 */
export const removeComments = (code: string): string => {
  const len = code.length;
  const out: string[] = [];
  const templateBraceStack: number[] = [];
  let inTemplateLiteral = false;
  let lastToken: LastTokenKind = "none";
  let i = 0;

  while (i < len) {
    if (inTemplateLiteral) {
      const ch = code[i];
      if (ch === "\\" && i + 1 < len) {
        out.push(ch, code[i + 1]);
        i += 2;
        continue;
      }
      if (ch === "`") {
        out.push(ch);
        inTemplateLiteral = false;
        lastToken = "expr-end";
        i++;
        continue;
      }
      if (ch === "$" && code[i + 1] === "{") {
        out.push("${");
        templateBraceStack.push(0);
        inTemplateLiteral = false;
        lastToken = "operator";
        i += 2;
        continue;
      }
      out.push(ch);
      i++;
      continue;
    }

    const ch = code[i];
    const next = code[i + 1];

    // Single-line comment: // ...
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < len && code[i] !== "\n" && code[i] !== "\r") {
        i++;
      }
      continue;
    }

    // Block comment: /* ... */
    if (ch === "/" && next === "*") {
      i += 2;
      let newlines = "";
      while (i < len && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") {
          newlines += "\n";
        }
        i++;
      }
      if (i < len) {
        i += 2;
      }
      out.push(" ", newlines);
      continue;
    }

    // HTML comment (e.g. in .vue files): <!-- ... -->
    if (
      ch === "<" &&
      next === "!" &&
      code[i + 2] === "-" &&
      code[i + 3] === "-"
    ) {
      i += 4;
      let newlines = "";
      while (
        i < len &&
        !(code[i] === "-" && code[i + 1] === "-" && code[i + 2] === ">")
      ) {
        if (code[i] === "\n") {
          newlines += "\n";
        }
        i++;
      }
      if (i < len) {
        i += 3;
      }
      out.push(" ", newlines);
      continue;
    }

    // Single- or double-quoted string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out.push(ch);
      i++;
      while (i < len) {
        const c = code[i];
        if (c === "\\" && i + 1 < len) {
          out.push(c, code[i + 1]);
          i += 2;
          continue;
        }
        out.push(c);
        i++;
        if (c === quote) {
          break;
        }
      }
      lastToken = "expr-end";
      continue;
    }

    // Template literal start
    if (ch === "`") {
      out.push(ch);
      inTemplateLiteral = true;
      i++;
      continue;
    }

    // Potential regex literal (never after `<` as in JSX/Vue closing tags `</div>`)
    if (
      ch === "/" &&
      code[i - 1] !== "<" &&
      (lastToken === "none" ||
        lastToken === "operator" ||
        lastToken === "keyword-before-regex")
    ) {
      let j = i + 1;
      let inCharClass = false;
      let closed = false;

      while (j < len) {
        const rc = code[j];
        if (rc === "\n" || rc === "\r") {
          break;
        }
        if (rc === "\\") {
          j += 2;
          continue;
        }
        if (rc === "[") {
          inCharClass = true;
          j++;
          continue;
        }
        if (rc === "]" && inCharClass) {
          inCharClass = false;
          j++;
          continue;
        }
        if (rc === "/" && !inCharClass) {
          closed = true;
          j++;
          while (j < len && /[a-zA-Z]/.test(code[j])) {
            j++;
          }
          break;
        }
        j++;
      }

      if (closed) {
        out.push(code.slice(i, j));
        lastToken = "expr-end";
        i = j;
        continue;
      }

      out.push(ch);
      lastToken = "operator";
      i++;
      continue;
    }

    // Track braces inside template literal `${ ... }` expressions
    if (ch === "{") {
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1]++;
      }
      out.push(ch);
      lastToken = "operator";
      i++;
      continue;
    }

    if (ch === "}") {
      out.push(ch);
      if (templateBraceStack.length > 0) {
        const depth = templateBraceStack[templateBraceStack.length - 1];
        if (depth === 0) {
          templateBraceStack.pop();
          inTemplateLiteral = true;
        } else {
          templateBraceStack[templateBraceStack.length - 1] = depth - 1;
        }
      }
      lastToken = "expr-end";
      i++;
      continue;
    }

    if (isWhitespace(ch)) {
      out.push(ch);
      i++;
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len && isIdentPart(code[i])) {
        i++;
      }
      const word = code.slice(start, i);
      out.push(word);
      lastToken = REGEX_PRECEDING_KEYWORDS.has(word)
        ? "keyword-before-regex"
        : "expr-end";
      continue;
    }

    if (isDigit(ch)) {
      const start = i;
      i++;
      while (i < len && /[0-9a-zA-Z_.]/.test(code[i])) {
        i++;
      }
      out.push(code.slice(start, i));
      lastToken = "expr-end";
      continue;
    }

    if ((ch === "+" && next === "+") || (ch === "-" && next === "-")) {
      out.push(ch, next);
      lastToken = "expr-end";
      i += 2;
      continue;
    }

    if (ch === ")" || ch === "]") {
      out.push(ch);
      lastToken = "expr-end";
      i++;
      continue;
    }

    out.push(ch);
    lastToken = "operator";
    i++;
  }

  return out.join("");
};
