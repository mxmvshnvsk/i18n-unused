/* eslint no-empty: ["error", { "allowEmptyCatch": true }] */

import { resolveFile } from "../helpers/files";

import { RunOptions } from "../types";
import fs from "fs";
import { parseRegex } from "../helpers/parseRegex";
import { defaultValues } from "./defaults";

export const initialize = async (
  inlineOptions: RunOptions,
): Promise<RunOptions> => {
  let config: RunOptions = { ...inlineOptions };

  try {
    const base = process.cwd();

    let configFile: Partial<RunOptions> = {};

    for (const ext of ["js", "cjs", "json"]) {
      const path = `${base}/i18n-unused.config.${ext}`;
      if (fs.existsSync(path)) {
        configFile = await resolveFile(path);
        // ⛔ There is no safe/reliable way to parse a function
        // ✔ When the file is a JSON need to parse the regex
        if (ext === "json") {
          const potentialRegex = [
            "translationContextMatcher",
            "translationKeyMatcher",
            "missedTranslationParser",
            "localeNameResolver",
          ];
          potentialRegex.forEach((value) => {
            if (Object.prototype.hasOwnProperty.call(configFile, value)) {
              configFile[value] = parseRegex(configFile[value]);
            }
          });
        }
        break;
      }
    }

    config = { ...configFile, ...inlineOptions };
  } catch (e) {}

  if (!config.localesPath) {
    throw new Error("Locales path is required");
  }

  if (!config.localesExtensions && !config.localeNameResolver) {
    config.localesExtensions = ["json"];
  }

  return { ...defaultValues, ...config };
};
