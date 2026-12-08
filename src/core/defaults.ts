import { RunOptions, RecursiveStruct } from "../types";

export const defaultValues: RunOptions = {
  srcPath: "",
  context: true,
  excludeKey: "",
  marker: "[UNUSED]",
  ignoreComments: false,
  flatTranslations: false,
  translationSeparator: ".",
  translationContextSeparator: "_",
  // Based on https://www.i18next.com/misc/json-format
  translationContextMatcher:
    /^(zero|one|two|few|many|other|male|female|0|1|2|3|4|5|plural|11|100)$/,
  srcExtensions: ["js", "ts", "jsx", "tsx", "vue"],
  translationKeyMatcher:
    /\bt\(\s*[`"']([^`"']+)[`"'][^)]*\)|i18nKey=[`"']([^`"']+)[`"']/gi,
  localeFileParser: (m: RecursiveStruct): RecursiveStruct =>
    (m.default || m) as RecursiveStruct,
  missedTranslationParser: /\(([^)]+)\)/,
  localeJsonStringifyIndent: 2,
};
