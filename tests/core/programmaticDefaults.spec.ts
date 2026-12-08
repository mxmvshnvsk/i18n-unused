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

describe("programmatic API default options", () => {
  const { resolveFile } = jest.requireMock("../../src/helpers/files") as {
    resolveFile: jest.Mock<() => Promise<Record<string, unknown>>>;
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("allows calling collectUnusedTranslations with no options argument using initialize defaults", async () => {
    resolveFile.mockResolvedValue({
      greeting: "Hello",
      unused: "Unused",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('greeting');
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
    );

    expect(result.translations[0].keys).toEqual(["unused"]);
    expect(result.totalCount).toBe(1);
  });

  it("allows disabling context without providing contextSeparator or contextMatcher", async () => {
    resolveFile.mockResolvedValue({
      item_one: "One item",
      item_other: "Many items",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('item_one');
    `);

    const result = await collectUnusedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      { context: false },
    );

    expect(result.translations[0].keys).toEqual(["item_other"]);
    expect(result.totalCount).toBe(1);
  });

  it("allows calling collectMissedTranslations with no options argument using initialize defaults", async () => {
    resolveFile.mockResolvedValue({
      greeting: "Hello",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('greeting');
      t('missing.key');
    `);

    const result = await collectMissedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
    );

    expect(result.totalStaticCount).toBe(1);
    expect(result.translations[0].staticKeys).toEqual(["missing.key"]);
  });

  it("allows calling collectMissedTranslations with { context: false } without separator/matcher", async () => {
    resolveFile.mockResolvedValue({
      item_one: "One item",
    });

    (fs.readFileSync as jest.Mock).mockReturnValue(`
      t('item_one');
      t('item');
    `);

    const result = await collectMissedTranslations(
      ["/locales/en.json"],
      ["/src/App.tsx"],
      { context: false },
    );

    expect(result.totalStaticCount).toBe(1);
    expect(result.translations[0].staticKeys).toEqual(["item"]);
  });
});
