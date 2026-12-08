import {
  resolveFile,
  generateFilesPaths,
  resolveSrcFilesPaths,
} from "../../src/helpers/files";
import { jest } from "@jest/globals";
import { pathToFileURL } from "url";
import { promises } from "fs";
import path from "path";

jest.mock("../../src/helpers/meta", () => ({
  importMetaUrl: () => pathToFileURL(__filename).toString(),
}));

jest.mock("fs", () => ({
  promises: {
    readdir: jest.fn(),
  },
}));
jest.mock("process", () => ({
  cwd: jest
    .fn()
    .mockReturnValue(() => "Users/JohnSmith/development/project-name"),
}));

const loaderMock = jest.fn(() => ({ foo: "bar" }));

describe("file", () => {
  describe("resolveFile", () => {
    it("should use custom loader", async () => {
      const filePath = "/locales/de/common.yml";
      const result = await resolveFile(filePath, undefined, loaderMock);
      expect(loaderMock).toHaveBeenCalledTimes(1);
      expect(loaderMock).toHaveBeenCalledWith(filePath);
      expect(result).toEqual({ foo: "bar" });
    });
  });

  describe("generateFilesPaths", () => {
    const originalProcess = process;

    beforeEach(() => {
      promises.readdir = jest.fn().mockReturnValue([
        { name: "catFile.jpeg", isDirectory: () => false },
        { name: "dogFile.png", isDirectory: () => false },
        { name: "catFile.php", isDirectory: () => false },
        { name: "Component.vue", isDirectory: () => false },
        { name: "Welcome.tsx", isDirectory: () => false },
      ]) as any;
    });

    it("handle one level directory paths", async () => {
      const srcPath = "/development/project-name";
      const result = await generateFilesPaths(srcPath, {});

      expect(result).toEqual([
        path.resolve(srcPath, "catFile.jpeg"),
        path.resolve(srcPath, "dogFile.png"),
        path.resolve(srcPath, "catFile.php"),
        path.resolve(srcPath, "Component.vue"),
        path.resolve(srcPath, "Welcome.tsx"),
      ]);
    });

    it("accepts multiple srcPath roots, flattens, and deduplicates results", async () => {
      const rootA = path.resolve(process.cwd(), "packages/app/src");
      const rootB = path.resolve(process.cwd(), "packages/shared/src");

      promises.readdir = jest.fn(async (dir: string) => {
        if (dir === rootA) {
          return [{ name: "App.tsx", isDirectory: () => false }];
        }
        if (dir === rootB) {
          return [{ name: "Shared.ts", isDirectory: () => false }];
        }
        return [];
      }) as any;

      const result = await generateFilesPaths([rootA, rootB, rootA], {
        srcExtensions: ["ts", "tsx"],
      });

      expect(result).toEqual([
        path.resolve(rootA, "App.tsx"),
        path.resolve(rootB, "Shared.ts"),
      ]);
    });

    it("resolves ignorePaths relative to the right root when multiple srcPaths are provided", async () => {
      const rootA = path.resolve(process.cwd(), "packages/app/src");
      const rootB = path.resolve(process.cwd(), "packages/shared/src");
      const rootAGen = path.resolve(rootA, "generated");
      const rootBGen = path.resolve(rootB, "generated");

      promises.readdir = jest.fn(async (dir: string) => {
        if (dir === rootA) {
          return [
            { name: "App.tsx", isDirectory: () => false },
            { name: "generated", isDirectory: () => true },
          ];
        }
        if (dir === rootAGen) {
          return [{ name: "SkipMe.ts", isDirectory: () => false }];
        }
        if (dir === rootB) {
          return [
            { name: "Shared.ts", isDirectory: () => false },
            { name: "generated", isDirectory: () => true },
          ];
        }
        if (dir === rootBGen) {
          return [{ name: "KeepMe.ts", isDirectory: () => false }];
        }
        return [];
      }) as any;

      const result = await resolveSrcFilesPaths(
        ["packages/app/src", "packages/shared/src"],
        {
          srcExtensions: ["ts", "tsx"],
          ignorePaths: ["packages/app/src/generated"],
        },
      );

      expect(result).toEqual([
        path.resolve(rootA, "App.tsx"),
        path.resolve(rootB, "Shared.ts"),
        path.resolve(rootBGen, "KeepMe.ts"),
      ]);
    });

    it("resolves ignorePaths relative to each root when not prefixed with root path", async () => {
      const rootA = path.resolve(process.cwd(), "packages/app/src");
      const rootB = path.resolve(process.cwd(), "packages/shared/src");

      promises.readdir = jest.fn(async (dir: string) => {
        if (dir === rootA) {
          return [
            { name: "App.tsx", isDirectory: () => false },
            { name: "__mocks__", isDirectory: () => true },
          ];
        }
        if (dir === rootB) {
          return [
            { name: "Shared.ts", isDirectory: () => false },
            { name: "__mocks__", isDirectory: () => true },
          ];
        }
        return [{ name: "Mock.ts", isDirectory: () => false }];
      }) as any;

      const result = await resolveSrcFilesPaths(
        ["packages/app/src", "packages/shared/src"],
        {
          srcExtensions: ["ts", "tsx"],
          ignorePaths: ["__mocks__"],
        },
      );

      expect(result).toEqual([
        path.resolve(rootA, "App.tsx"),
        path.resolve(rootB, "Shared.ts"),
      ]);
    });
  });
});
