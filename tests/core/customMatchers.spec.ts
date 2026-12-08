import { collectUnusedTranslations } from "../../src/core/translations";
import { extractRegexMatches } from "../../src/helpers/parseRegex";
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

describe("custom matcher captures and translationKeyPrefixMatcher", () => {
  const { resolveFile } = jest.requireMock("../../src/helpers/files") as {
    resolveFile: jest.Mock<() => Promise<Record<string, unknown>>>;
  };

  const baseOptions = {
    context: false,
    contextSeparator: "_",
    contextMatcher: /^(zero|one|two|few|many|other)$/,
    ignoreComments: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("extractRegexMatches", () => {
    it("returns first non-empty capture group when regex defines groups", () => {
      const code = `
        const a = { translationKey: 'errors.required' };
        const b = { labelKey: "fields.name" };
      `;
      const matcher =
        /translationKey:\s*['"]([^'"]+)['"]|labelKey:\s*['"]([^'"]+)['"]/g;

      expect(extractRegexMatches(code, matcher)).toEqual([
        "errors.required",
        "fields.name",
      ]);
    });

    it("returns full matches when regex has no capture groups", () => {
      const code = `const a = 'errors.required'; const b = 'errors.invalid';`;
      const matcher = /errors\.[a-z]+/g;

      expect(extractRegexMatches(code, matcher)).toEqual([
        "errors.required",
        "errors.invalid",
      ]);
    });

    it("finds all matches even without the global flag and does not mutate lastIndex", () => {
      const code = `translationKey: 'a.b', translationKey: 'c.d'`;
      const matcher = /translationKey:\s*'([^']+)'/;
      expect(extractRegexMatches(code, matcher)).toEqual(["a.b", "c.d"]);
      expect(matcher.lastIndex).toBe(0);
    });
  });

  describe("translationKeyMatcher captures in collectUnusedTranslations", () => {
    it("adds the captured key (not the full match) to matchKeysSet", async () => {
      resolveFile.mockResolvedValue({
        errors: {
          required: "Required",
          unused: "Unused",
        },
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        export const fieldConfig = {
          translationKey: 'errors.required',
        };
      `);

      const seenKeys: string[] = [];
      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/config.ts"],
        {
          ...baseOptions,
          translationKeyMatcher: /translationKey:\s*['"]([^'"]+)['"]/g,
          customChecker: (matchKeys, translationKeys) => {
            seenKeys.push(...matchKeys);
            [...translationKeys].forEach((k) => {
              if (matchKeys.has(k)) {
                translationKeys.splice(translationKeys.indexOf(k), 1);
              }
            });
          },
        },
      );

      expect(seenKeys).toEqual(["errors.required"]);
      expect(result.translations[0].keys).toEqual(["errors.unused"]);
    });

    it("preserves full-match behavior when translationKeyMatcher has no capture groups", async () => {
      resolveFile.mockResolvedValue({
        errors: {
          required: "Required",
          unused: "Unused",
        },
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        const key = 'errors.required';
      `);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/config.ts"],
        {
          ...baseOptions,
          translationKeyMatcher: /errors\.[a-z]+/g,
        },
      );

      expect(result.translations[0].keys).toEqual(["errors.unused"]);
    });
  });

  describe("translationKeyPrefixMatcher", () => {
    it("marks exact prefix and entire subtree under prefix + separator as used without matching sibling prefixes", async () => {
      resolveFile.mockResolvedValue({
        some: {
          subtree: {
            title: "Title",
            nested: {
              label: "Label",
            },
          },
          subtreeOther: {
            title: "Other Title",
          },
        },
        leafPrefix: "Exact Leaf",
        other: "Unused",
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        const config = {
          i18nKeyPrefix: 'some.subtree',
          leaf: { i18nKeyPrefix: 'leafPrefix' },
        };
      `);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/config.ts"],
        {
          ...baseOptions,
          translationKeyPrefixMatcher: /i18nKeyPrefix:\s*['"]([^'"]+)['"]/g,
        },
      );

      expect(result.translations[0].keys).toEqual([
        "some.subtreeOther.title",
        "other",
      ]);
    });

    it("respects custom translationSeparator", async () => {
      resolveFile.mockResolvedValue({
        "some/subtree/title": "Title",
        "some/subtreeOther/title": "Other",
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        const config = { i18nKeyPrefix: 'some/subtree' };
      `);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/config.ts"],
        {
          ...baseOptions,
          translationSeparator: "/",
          translationKeyPrefixMatcher: /i18nKeyPrefix:\s*['"]([^'"]+)['"]/g,
        },
      );

      expect(result.translations[0].keys).toEqual(["some/subtreeOther/title"]);
    });

    it("respects ignoreComments: true for translationKeyMatcher and translationKeyPrefixMatcher", async () => {
      resolveFile.mockResolvedValue({
        commented: {
          key: "Commented Key",
          prefix: {
            child: "Commented Child",
          },
        },
        active: {
          key: "Active Key",
          prefix: {
            child: "Active Child",
          },
        },
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        // translationKey: 'commented.key'
        // i18nKeyPrefix: 'commented.prefix'
        const cfg = {
          translationKey: 'active.key',
          i18nKeyPrefix: 'active.prefix',
        };
      `);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/config.ts"],
        {
          ...baseOptions,
          ignoreComments: true,
          translationKeyMatcher: /translationKey:\s*['"]([^'"]+)['"]/g,
          translationKeyPrefixMatcher: /i18nKeyPrefix:\s*['"]([^'"]+)['"]/g,
        },
      );

      expect(result.translations[0].keys).toEqual([
        "commented.key",
        "commented.prefix.child",
      ]);
    });
  });
});
