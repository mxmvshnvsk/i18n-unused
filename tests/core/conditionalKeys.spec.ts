import { extractTranslationUsages } from "../../src/helpers/extractKeys";
import {
  collectUnusedTranslations,
  collectMissedTranslations,
} from "../../src/core/translations";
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

describe("conditional and logical expression translation keys", () => {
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
    missedTranslationParser: /\(([^)]+)\)/,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("extractTranslationUsages", () => {
    it("extracts both branches of a ternary expression in t()", () => {
      const code = `
        const { t } = useTranslation('common', { keyPrefix: 'status' });
        const label = t(isActive ? 'active' : 'inactive');
      `;

      const result = extractTranslationUsages(code);

      expect(result.usages).toHaveLength(2);
      expect(result.allKeys.has("common.status.active")).toBe(true);
      expect(result.allKeys.has("status.active")).toBe(true);
      expect(result.allKeys.has("common.status.inactive")).toBe(true);
      expect(result.allKeys.has("status.inactive")).toBe(true);
    });

    it("extracts nested ternary and template-literal branches with accurate isDynamic flags", () => {
      const code = `
        const label = t(a ? \`steps.\${kind}.title\` : b ? 'steps.secondary' : 'steps.default');
      `;

      const result = extractTranslationUsages(code);

      expect(result.usages).toHaveLength(3);
      expect(result.usages[0].rawKey).toBe("steps.${kind}.title");
      expect(result.usages[0].isDynamic).toBe(true);
      expect(result.usages[1].rawKey).toBe("steps.secondary");
      expect(result.usages[1].isDynamic).toBe(false);
      expect(result.usages[2].rawKey).toBe("steps.default");
      expect(result.usages[2].isDynamic).toBe(false);
    });

    it("extracts only string/template branches from logical expressions (ignoring identifier operands)", () => {
      const code = `
        const a = t(dynamicKey || 'fallback.or');
        const b = t(maybeKey ?? 'fallback.nullish');
        const c = t(isEnabled && 'enabled.label');
        const d = t(unknownA || unknownB);
      `;

      const result = extractTranslationUsages(code);

      expect(result.usages.map((u) => u.rawKey)).toEqual([
        "fallback.or",
        "fallback.nullish",
        "enabled.label",
      ]);
      expect(result.allKeys.has("dynamicKey")).toBe(false);
      expect(result.allKeys.has("maybeKey")).toBe(false);
      expect(result.allKeys.has("isEnabled")).toBe(false);
      expect(result.allKeys.has("unknownA")).toBe(false);
    });

    it("extracts conditional and logical branches from <Trans i18nKey={...} />", () => {
      const code = `
        export const Banner = ({ isEdit, customKey }) => (
          <div>
            <Trans ns="auth" keyPrefix="form" i18nKey={isEdit ? 'editTitle' : 'createTitle'} />
            <Trans i18nKey={customKey || 'defaultNotice'} />
          </div>
        );
      `;

      const result = extractTranslationUsages(code);

      expect(result.usages.map((u) => u.rawKey)).toEqual([
        "editTitle",
        "createTitle",
        "defaultNotice",
      ]);
      expect(result.allKeys.has("auth.form.editTitle")).toBe(true);
      expect(result.allKeys.has("auth.form.createTitle")).toBe(true);
      expect(result.allKeys.has("defaultNotice")).toBe(true);
      expect(result.allKeys.has("customKey")).toBe(false);
    });
  });

  describe("collectUnusedTranslations and collectMissedTranslations", () => {
    it("marks both branches of conditional and fallback keys as used", async () => {
      resolveFile.mockResolvedValue({
        a: "Branch A",
        b: "Branch B",
        fallback: "Fallback",
        unused: "Unused",
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        const first = t(cond ? 'a' : 'b');
        const second = t(userKey || 'fallback');
      `);

      const result = await collectUnusedTranslations(
        ["/locales/en.json"],
        ["/src/App.tsx"],
        baseOptions,
      );

      expect(result.translations[0].keys).toEqual(["unused"]);
    });

    it("checks each branch individually in collectMissedTranslations", async () => {
      resolveFile.mockResolvedValue({
        a: "Branch A",
      });

      (fs.readFileSync as jest.Mock).mockReturnValue(`
        const first = t(cond ? 'a' : 'missing.branch');
        const second = t(userKey || 'missing.fallback');
      `);

      const result = await collectMissedTranslations(
        ["/locales/en.json"],
        ["/src/App.tsx"],
        baseOptions,
      );

      expect(result.totalStaticCount).toBe(2);
      expect(result.translations[0].staticKeys).toEqual([
        "missing.branch",
        "missing.fallback",
      ]);
    });
  });
});
