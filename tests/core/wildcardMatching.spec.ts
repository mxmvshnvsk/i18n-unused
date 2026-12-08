import { collectUnusedTranslations } from "../../src/core/translations";
import { jest } from "@jest/globals";
import { pathToFileURL } from "url";
import fs from "fs";

jest.mock("../../src/helpers/meta", () => ({
  importMetaUrl: () => pathToFileURL(__filename).toString(),
}));

jest.mock("fs", () => ({
  ...(jest.requireActual("fs") as Record<string, unknown>),
  readFileSync: jest.fn(),
}));

jest.mock("../../src/helpers/files", () => ({
  ...(jest.requireActual("../../src/helpers/files") as Record<string, unknown>),
  resolveFile: jest.fn(),
}));

describe("template-literal wildcard matching and strictKeyMatching", () => {
  const { resolveFile } = jest.requireMock("../../src/helpers/files") as {
    resolveFile: jest.Mock<() => Promise<Record<string, unknown>>>;
  };

  const baseOptions = {
    context: false,
    contextSeparator: "_",
    contextMatcher: /^(zero|one|two|few|many|other)$/,
    ignoreComments: false,
    translationKeyMatcher:
      /\bt\(\s*[`"']([^`"']+)[`"'][^)]*\)|i18nKey=[`"']([^`"']+)[`"']/gi,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("matches single-segment template-literal keys as wildcards and rejects multi-segment keys", async () => {
    resolveFile.mockResolvedValue({
      fields: {
        steps: {
          foo: {
            name: "Foo",
            bar: {
              name: "Foo Bar",
            },
          },
          baz: {
            name: "Baz",
            unused: "Unused",
          },
        },
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const label = t(\`fields.steps.\${type}.name\`);
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(result.translations[0].keys).toEqual([
      "fields.steps.foo.bar.name",
      "fields.steps.baz.unused",
    ]);
    expect(result.totalCount).toBe(2);
  });

  it("works with useTranslation keyPrefix and template-literal key while ignoring leading-${ fallback", async () => {
    resolveFile.mockResolvedValue({
      fields: {
        alpha: "Alpha",
        beta: "Beta",
      },
      other: {
        unrelated: "Unrelated",
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const Form = () => {
        const { t } = useTranslation('common', { keyPrefix: 'fields' });
        return <span>{t(\`\${fieldKey}\`)}</span>;
      };
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/Form.tsx"],
      baseOptions,
    );

    // fields.${fieldKey} matches fields.alpha and fields.beta,
    // while the unprefixed fallback ${fieldKey} is ignored so other.unrelated remains unused.
    expect(result.translations[0].keys).toEqual(["other.unrelated"]);
    expect(result.totalCount).toBe(1);
  });

  it("ignores unprefixed t(`${x}`) so it does not match the whole tree", async () => {
    resolveFile.mockResolvedValue({
      alpha: "Alpha",
      nested: {
        beta: "Beta",
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const label = t(\`\${dynamicKey}\`);
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(result.translations[0].keys).toEqual(["alpha", "nested.beta"]);
    expect(result.totalCount).toBe(2);
  });

  it("escapes regex metacharacters in literal segments of template-literal keys", async () => {
    resolveFile.mockResolvedValue({
      "cost($)": {
        usd: { "total+tax": "Total" },
      },
      costX$X: {
        usd: { "total+tax": "Should stay unused" },
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const label = t(\`cost($).\${currency}.total+tax\`);
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(result.translations[0].keys).toEqual(["costX$X.usd.total+tax"]);
  });

  it("preserves substring includes fallback by default and disables it with strictKeyMatching: true", async () => {
    resolveFile.mockResolvedValue({
      error: "Generic error",
      errorDetails: "Detailed error",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const msg = t('errorDetails');
    `);

    const defaultResult = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );
    expect(defaultResult.translations[0].keys).toEqual([]);

    const strictResult = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      {
        ...baseOptions,
        strictKeyMatching: true,
      },
    );
    expect(strictResult.translations[0].keys).toEqual(["error"]);
    expect(strictResult.totalCount).toBe(1);
  });

  it("respects custom translationSeparator for wildcard matching", async () => {
    resolveFile.mockResolvedValue({
      "fields/foo/name": "Foo",
      "fields/foo/bar/name": "Foo Bar",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const msg = t(\`fields/\${type}/name\`);
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      {
        ...baseOptions,
        translationSeparator: "/",
        strictKeyMatching: true,
      },
    );

    expect(result.translations[0].keys).toEqual(["fields/foo/bar/name"]);
  });
});
