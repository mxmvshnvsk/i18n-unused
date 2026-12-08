import { collectUnusedTranslations } from "../../src/core/translations";
import { isKeyIgnored } from "../../src/helpers/flatKeys";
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

describe("ignoreKeys option", () => {
  const { resolveFile } = jest.requireMock("../../src/helpers/files") as {
    resolveFile: jest.Mock<(p: string) => Promise<Record<string, unknown>>>;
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

  describe("isKeyIgnored", () => {
    it("matches exact strings without matching substrings", () => {
      expect(isKeyIgnored("buttons.save", ["buttons.save"])).toBe(true);
      expect(isKeyIgnored("buttons.saveAndClose", ["buttons.save"])).toBe(
        false,
      );
      expect(isKeyIgnored("form.buttons.save", ["buttons.save"])).toBe(false);
    });

    it("matches namespace:key strings only for the matching namespace", () => {
      expect(
        isKeyIgnored("buttons.save", ["common:buttons.save"], "common"),
      ).toBe(true);
      expect(
        isKeyIgnored("buttons.save", ["common:buttons.save"], "auth"),
      ).toBe(false);
    });

    it("matches RegExp entries against the flattened key including global regexes", () => {
      const globalRe = /^errors\.code_\d+$/g;
      expect(isKeyIgnored("errors.code_404", [globalRe])).toBe(true);
      expect(isKeyIgnored("errors.code_500", [globalRe])).toBe(true);
      expect(isKeyIgnored("errors.code_abc", [globalRe])).toBe(false);
    });
  });

  describe("collectUnusedTranslations with ignoreKeys", () => {
    it("excludes exact string keys and RegExp matches without hiding substring neighbors", async () => {
      resolveFile.mockResolvedValue({
        buttons: {
          save: "Save",
          saveAndClose: "Save & Close",
        },
        errors: {
          code_404: "Not found",
          code_500: "Server error",
          generic: "Something went wrong",
        },
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`const x = 1;`);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/App.tsx"],
        {
          ...baseOptions,
          ignoreKeys: ["buttons.save", /^errors\.code_\d+$/],
        },
      );

      expect(result.translations[0].keys).toEqual([
        "buttons.saveAndClose",
        "errors.generic",
      ]);
      expect(result.totalCount).toBe(2);
    });

    it("supports ns:key scoping across multiple locale files", async () => {
      resolveFile.mockImplementation(async (filePath: string) => {
        if (filePath.endsWith("common.json")) {
          return { title: "Common Title", unused: "Common Unused" };
        }
        return { title: "Auth Title", unused: "Auth Unused" };
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`const x = 1;`);

      const result = await collectUnusedTranslations(
        ["/locales/en/common.json", "/locales/en/auth.json"],
        ["/src/App.tsx"],
        {
          ...baseOptions,
          ignoreKeys: ["common:title"],
        },
      );

      expect(result.translations[0].keys).toEqual(["unused"]);
      expect(result.translations[1].keys).toEqual(["title", "unused"]);
      expect(result.totalCount).toBe(3);
    });
  });
});
