import { tsImport } from "ts-import";

import { createRequire } from "module";

import { readFileSync, Dirent, promises as FsPromises } from "fs";

import path from "path";

import {
  ModuleResolver,
  ModuleNameResolver,
  RecursiveStruct,
  CustomFileLoader,
} from "../types";
import { importMetaUrl } from "./meta";

export const getFileSizeKb = (str: string): number =>
  Buffer.byteLength(str, "utf8") / 1000;

export const isSubstrInFile = (filePath: string, substr: string): boolean => {
  const file = readFileSync(filePath).toString();

  return file.includes(substr);
};

const isNodeVersion22OrAbove = () => {
  const version = process.version.match(/^v(\d+)/);
  return version && parseInt(version[1], 10) >= 22;
};

export const resolveFile = async (
  filePath: string,
  resolver: ModuleResolver = (m) => m,
  loader?: CustomFileLoader,
): Promise<RecursiveStruct> => {
  const [, ext] = filePath.match(/\.([0-9a-z]+)(?:[?#]|$)/i) || [];
  let m = {};

  if (loader) {
    m = loader(filePath);
  } else if (ext === "ts") {
    m = await tsImport.compile(filePath);
  } else if (["js", "cjs"].includes(ext)) {
    let r = createRequire(importMetaUrl());
    if (!isNodeVersion22OrAbove()) {
      r = r("esm")(m /*, options*/);
    }
    m = r(filePath);
  } else if (ext === "json") {
    const r = createRequire(importMetaUrl());
    m = r(filePath);
  }

  return resolver(m);
};

const useFileNameResolver = (
  resolver: ModuleNameResolver,
  name: string,
): boolean => {
  if (resolver instanceof RegExp) {
    return resolver.test(name);
  }
  if (typeof resolver === "function") {
    return resolver(name);
  }

  return false;
};

interface options {
  basePath?: string;
  ignorePaths?: string[];
  srcExtensions?: string[];
  fileNameResolver?: ModuleNameResolver;
}

const toPosixPath = (p: string): string => p.replace(/\\/g, "/");

const normalizeIgnorePath = (p: string): string =>
  toPosixPath(p)
    .replace(/^\.\//, "")
    .replace(/\/+$/, "");

const isPathIgnored = (
  nextPath: string,
  fullBasePath: string,
  ignorePaths: string[],
): boolean => {
  const pathFromBasePath = toPosixPath(path.relative(fullBasePath, nextPath));
  const pathFromCwd = toPosixPath(path.relative(process.cwd(), nextPath));
  const normalizedNextPath = toPosixPath(nextPath);

  return ignorePaths.some((rawIgnorePath) => {
    const ignorePath = normalizeIgnorePath(rawIgnorePath);
    if (!ignorePath) {
      return false;
    }

    if (path.isAbsolute(rawIgnorePath)) {
      return (
        normalizedNextPath === ignorePath ||
        normalizedNextPath.startsWith(`${ignorePath}/`)
      );
    }

    return (
      pathFromBasePath === ignorePath ||
      pathFromBasePath.startsWith(`${ignorePath}/`) ||
      pathFromCwd === ignorePath ||
      pathFromCwd.startsWith(`${ignorePath}/`)
    );
  });
};

export const generateFilesPaths = async (
  srcPath: string | string[],
  { basePath, ignorePaths, srcExtensions, fileNameResolver }: options = {},
): Promise<string[]> => {
  if (Array.isArray(srcPath)) {
    const nested = await Promise.all(
      srcPath.map((root) =>
        generateFilesPaths(root, {
          basePath: basePath ?? root,
          ignorePaths,
          srcExtensions,
          fileNameResolver,
        }),
      ),
    );
    return [...new Set(nested.flat())];
  }

  const resolvedBasePath =
    basePath !== undefined
      ? path.resolve(process.cwd(), basePath)
      : path.resolve(srcPath);

  // Dirent: https://nodejs.org/api/fs.html#class-fsdirent
  const entries: Dirent[] = await FsPromises.readdir(srcPath, {
    withFileTypes: true,
  });
  const files = await entries.reduce(async (accPromise, dirent: Dirent) => {
    const nextPath: string = path.resolve(srcPath, dirent.name);
    const acc = await accPromise;

    if (ignorePaths && isPathIgnored(nextPath, resolvedBasePath, ignorePaths)) {
      return acc;
    }

    if (dirent.isDirectory()) {
      const generatedNextPath = await generateFilesPaths(nextPath, {
        basePath: basePath ?? srcPath,
        ignorePaths,
        srcExtensions,
        fileNameResolver,
      });

      acc.push(...generatedNextPath);

      return acc;
    }

    const fileName = path.basename(nextPath);

    if (srcExtensions) {
      const [, ext] = fileName.match(/\.([0-9a-z]+)(?:[?#]|$)/i) || [];
      const validExtension = srcExtensions.some((_ext: string) => {
        if (_ext === ext && fileNameResolver) {
          return useFileNameResolver(fileNameResolver, fileName);
        }

        return _ext === ext;
      });

      if (!validExtension) {
        return acc;
      }
    }

    if (fileNameResolver && !useFileNameResolver(fileNameResolver, fileName)) {
      return acc;
    }

    acc.push(nextPath);

    return acc;
  }, Promise.resolve([]));

  return files;
};

export const resolveSrcFilesPaths = async (
  srcPath: string | string[] = "",
  opts: Omit<options, "basePath"> = {},
): Promise<string[]> => {
  const roots = (Array.isArray(srcPath) ? srcPath : [srcPath]).map((root) =>
    path.resolve(process.cwd(), root),
  );
  return generateFilesPaths(roots, opts);
};
