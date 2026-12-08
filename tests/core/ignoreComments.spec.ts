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

describe("ignoreComments handling in collectUnusedTranslations and collectMissedTranslations", () => {
  const { resolveFile } = jest.requireMock("../../src/helpers/files") as {
    resolveFile: jest.Mock<() => Promise<Record<string, unknown>>>;
  };

  const baseOptions = {
    context: false,
    contextSeparator: "_",
    contextMatcher: /^(zero|one|two|few|many|other)$/,
    ignoreComments: true,
    translationKeyMatcher:
      /\bt\(\s*[`"']([^`"']+)[`"'][^)]*\)|i18nKey=[`"']([^`"']+)[`"']/gi,
    missedTranslationParser: /\(([^)]+)\)/,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not swallow code after a single-line block comment when ignoreComments is true", async () => {
    resolveFile.mockResolvedValue({
      sameLine: "Same line",
      nextLine: "Next line",
      commented: "Commented",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      /* single-line block comment */ const a = t('sameLine');
      /* another single-line comment */
      const b = t('nextLine');
      /* t('commented') */
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(result.translations[0].keys).toEqual(["commented"]);
  });

  it("ignores custom matcher matches inside comments while keeping matches after single-line block comments and // in strings", async () => {
    resolveFile.mockResolvedValue({
      errors: {
        real: "Real",
        afterUrl: "After URL",
        commented: "Commented",
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      /* header */
      const cfg = {
        url: "https://example.com",
        translationKey: 'errors.real',
      };
      // translationKey: 'errors.commented'
      /*
       * translationKey: 'errors.commented'
       */
      const cfg2 = { translationKey: 'errors.afterUrl' };
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/config.ts"],
      {
        ...baseOptions,
        translationKeyMatcher: /translationKey:\s*['"]([^'"]+)['"]/g,
      },
    );

    expect(result.translations[0].keys).toEqual(["errors.commented"]);
  });

  it("respects HTML comments in .vue files when ignoreComments is true", async () => {
    resolveFile.mockResolvedValue({
      vue: {
        used: "Used",
        commented: "Commented",
      },
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      <template>
        <!-- <p>{{ $t('vue.commented') }}</p> -->
        <p>{{ $t('vue.used') }}</p>
      </template>
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.vue"],
      {
        ...baseOptions,
        translationKeyMatcher: /\$t\(\s*['"]([^'"]+)['"]\s*\)/g,
      },
    );

    expect(result.translations[0].keys).toEqual(["vue.commented"]);
  });

  it("does not report keys inside comments as missed when ignoreComments is true", async () => {
    resolveFile.mockResolvedValue({
      existing: "Existing",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      /* single-line comment */ const a = t('existing');
      // t('commented.missed')
      /*
       * t('multiline.missed')
       */
      const b = t('real.missed');
    `);

    const result = await collectMissedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(result.totalStaticCount).toBe(1);
    expect(result.translations[0].staticKeys).toEqual(["real.missed"]);
  });
});
