import { initialize } from "../../src/core/initialize";
import {
  collectUnusedTranslations,
  collectMissedTranslations,
} from "../../src/core/translations";
import {
  displayUnusedTranslations,
  displayMissedTranslations,
} from "../../src/actions/display";
import { markUnusedTranslations } from "../../src/actions/mark";
import { removeUnusedTranslations } from "../../src/actions/remove";
import { syncTranslations } from "../../src/actions/sync";
import { jest } from "@jest/globals";
import { pathToFileURL } from "url";
import fs from "fs";

jest.mock("../../src/helpers/meta", () => ({
  importMetaUrl: () => pathToFileURL(__filename).toString(),
}));

jest.mock("fs", () => ({
  ...(jest.requireActual("fs") as Record<string, unknown>),
  readFileSync: jest.fn(),
  existsSync: jest.fn().mockReturnValue(false),
}));

jest.mock("../../src/helpers/files", () => ({
  ...(jest.requireActual("../../src/helpers/files") as Record<string, unknown>),
  resolveFile: jest.fn(),
  generateFilesPaths: jest.fn(),
}));

describe("in-memory locales support", () => {
  const { resolveFile, generateFilesPaths } = jest.requireMock(
    "../../src/helpers/files",
  ) as {
    resolveFile: jest.Mock;
    generateFilesPaths: jest.Mock<() => Promise<string[]>>;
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
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "table").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("allows initialize without localesPath when locales is provided, and rejects when both are missing", async () => {
    await expect(
      initialize({ localeJsonStringifyIndent: 2 }),
    ).rejects.toThrow(/localesPath|locales/i);

    const cfg = await initialize({
      locales: { common: { save: "Save" } },
      localeJsonStringifyIndent: 2,
    });
    expect(cfg.locales).toEqual({ common: { save: "Save" } });
  });

  it("collects unused translations directly from in-memory locales with namespace and localePath set", async () => {
    (fs.readFileSync as jest.Mock).mockReturnValue(`
      const { t } = useTranslation('common');
      t('buttons.save');
      t('auth:login.title');
    `);

    const result = await collectUnusedTranslations(
      {
        common: {
          buttons: {
            save: "Save",
            cancel: "Cancel",
          },
        },
        auth: {
          login: {
            title: "Login",
            subtitle: "Enter credentials",
          },
        },
      },
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(resolveFile).not.toHaveBeenCalled();
    expect(result.totalCount).toBe(2);
    expect(result.translations).toEqual([
      {
        localePath: "common",
        namespace: "common",
        keys: ["buttons.cancel"],
        count: 1,
      },
      {
        localePath: "auth",
        namespace: "auth",
        keys: ["login.subtitle"],
        count: 1,
      },
    ]);
  });

  it("collects missed translations directly from in-memory locales", async () => {
    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('buttons.save');
      t('buttons.missing');
    `);

    const result = await collectMissedTranslations(
      {
        common: {
          buttons: {
            save: "Save",
          },
        },
      },
      ["/src/App.tsx"],
      baseOptions,
    );

    expect(resolveFile).not.toHaveBeenCalled();
    expect(result.totalStaticCount).toBe(1);
    expect(result.translations[0].staticKeys).toEqual(["buttons.missing"]);
  });

  it("supports in-memory locales in displayUnusedTranslations and displayMissedTranslations", async () => {
    generateFilesPaths.mockResolvedValue(["/src/App.tsx"]);
    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('used');
      t('missing');
    `);

    const unused = await displayUnusedTranslations({
      locales: { common: { used: "Used", unused: "Unused" } },
      srcPath: "src",
      localeJsonStringifyIndent: 2,
    });
    expect(unused.totalCount).toBe(1);
    expect(unused.translations[0].localePath).toBe("common");
    expect(unused.translations[0].namespace).toBe("common");
    expect(unused.translations[0].keys).toEqual(["unused"]);

    const missed = await displayMissedTranslations({
      locales: { common: { used: "Used" } },
      srcPath: "src",
      localeJsonStringifyIndent: 2,
    });
    expect(missed.totalStaticCount).toBe(1);
    expect(missed.translations[0].staticKeys).toEqual(["missing"]);
  });

  it("throws a clear error in mark, remove, and sync when locales is used without localesPath", async () => {
    const opts = {
      locales: { common: { a: "A" } },
      srcPath: "src",
      localeJsonStringifyIndent: 2,
    };

    await expect(markUnusedTranslations(opts)).rejects.toThrow(
      /localesPath is required/i,
    );
    await expect(removeUnusedTranslations(opts)).rejects.toThrow(
      /localesPath is required/i,
    );
    await expect(syncTranslations("en.json", "de.json", opts)).rejects.toThrow(
      /localesPath is required/i,
    );
  });
});
