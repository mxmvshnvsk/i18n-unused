import { removeComments } from "../../src/helpers/removeComments";

describe("removeComments", () => {
  it("strips single-line block comment without swallowing code on the same or following lines", () => {
    const code = [
      "/* eslint-disable-next-line */ const a = t('sameLine');",
      "/* standalone block comment */",
      "const b = t('nextLine');",
    ].join("\n");

    const stripped = removeComments(code);

    expect(stripped).not.toContain("eslint-disable-next-line");
    expect(stripped).not.toContain("standalone block comment");
    expect(stripped).toContain("const a = t('sameLine');");
    expect(stripped).toContain("const b = t('nextLine');");
  });

  it("strips multi-line block comments while keeping subsequent code", () => {
    const code = [
      "/*",
      " * Multi-line comment",
      " * t('commented.key')",
      " */",
      "const x = t('real.key');",
    ].join("\n");

    const stripped = removeComments(code);

    expect(stripped).not.toContain("commented.key");
    expect(stripped).toContain("const x = t('real.key');");
  });

  it("preserves // and /* */ inside single- and double-quoted strings", () => {
    const code = [
      `const url1 = "https://example.com/a/*b*/"; // trailing comment`,
      `const url2 = 'http://example.org // not a comment';`,
      `const escaped = 'it\\'s // still a string';`,
      `const key = t('after.strings');`,
    ].join("\n");

    const stripped = removeComments(code);

    expect(stripped).toContain(`"https://example.com/a/*b*/"`);
    expect(stripped).toContain(`'http://example.org // not a comment'`);
    expect(stripped).toContain(`'it\\'s // still a string'`);
    expect(stripped).toContain(`t('after.strings')`);
    expect(stripped).not.toContain("trailing comment");
  });

  it("preserves // and /* */ in template literal text while stripping comments inside ${...}", () => {
    const code =
      "const msg = `https://example.com /* keep */ ${/* strip */ t('inside.tpl')}`;";

    const stripped = removeComments(code);

    expect(stripped).toContain("https://example.com /* keep */");
    expect(stripped).not.toContain("strip");
    expect(stripped).toContain("t('inside.tpl')");
  });

  it("preserves // and /* inside regex literals", () => {
    const code = [
      "const re1 = /https?:\\/\\//g; // strip this",
      "const re2 = /\\/\\*.*\\*\\//;",
      "const re3 = /[a/b]//i;",
      "const k = t('after.regex');",
    ].join("\n");

    const stripped = removeComments(code);

    expect(stripped).toContain("/https?:\\/\\//g;");
    expect(stripped).toContain("/\\/\\*.*\\*\\//;");
    expect(stripped).toContain("t('after.regex');");
    expect(stripped).not.toContain("strip this");
  });

  it("handles division operators without confusing them with regex literals", () => {
    const code = [
      "const ratio = total / count; // division comment",
      "const k = t('after.division');",
    ].join("\n");

    const stripped = removeComments(code);

    expect(stripped).toContain("const ratio = total / count;");
    expect(stripped).not.toContain("division comment");
    expect(stripped).toContain("t('after.division');");
  });

  it("strips single-line and multi-line HTML comments for .vue files", () => {
    const vueCode = [
      "<template>",
      "  <!-- <span>{{ $t('commented.single') }}</span> -->",
      "  <!--",
      "    <span>{{ $t('commented.multi') }}</span>",
      "  -->",
      "  <div>{{ $t('active.vue') }}</div>",
      "</template>",
    ].join("\n");

    const stripped = removeComments(vueCode);

    expect(stripped).not.toContain("commented.single");
    expect(stripped).not.toContain("commented.multi");
    expect(stripped).toContain("<div>{{ $t('active.vue') }}</div>");
  });

  it("does not misinterpret JSX closing tags as regex literals", () => {
    const jsx = [
      "export const C = () => (",
      "  <div>",
      "    <span>{t('first')}</span> // trailing comment",
      "    <span>{t('second')}</span>",
      "  </div>",
      ");",
    ].join("\n");

    const stripped = removeComments(jsx);

    expect(stripped).toContain("t('first')");
    expect(stripped).toContain("t('second')");
    expect(stripped).not.toContain("trailing comment");
  });
});
