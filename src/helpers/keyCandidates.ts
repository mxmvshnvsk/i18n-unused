/**
 * Generate all possible candidate translation keys for a given key, prefix, and namespaces
 * (e.g. `auth.login.submit`, `login.submit`, `submit`).
 */
export const buildKeyCandidates = (
  rawKey: string,
  keyPrefix?: string,
  namespaces: string[] = [],
): string[] => {
  const candidates: string[] = [];

  const colonIndex = rawKey.indexOf(":");
  const hasInlineNs = colonIndex > 0;
  const inlineNs = hasInlineNs ? rawKey.substring(0, colonIndex) : undefined;
  const keyWithoutInlineNs = hasInlineNs
    ? rawKey.substring(colonIndex + 1)
    : rawKey;

  if (hasInlineNs && inlineNs && keyWithoutInlineNs) {
    if (keyPrefix) {
      candidates.push(`${inlineNs}.${keyPrefix}.${keyWithoutInlineNs}`);
      candidates.push(`${inlineNs}.${keyWithoutInlineNs}`);
      candidates.push(`${keyPrefix}.${keyWithoutInlineNs}`);
    } else {
      candidates.push(`${inlineNs}.${keyWithoutInlineNs}`);
    }
    candidates.push(keyWithoutInlineNs);
  }

  if (keyPrefix) {
    const prefixed = `${keyPrefix}.${rawKey}`;
    // Namespace + keyPrefix + key (e.g. auth.login.submit)
    for (const ns of namespaces) {
      if (ns) {
        candidates.push(`${ns}.${prefixed}`);
      }
    }
    // keyPrefix + key (e.g. login.submit)
    candidates.push(prefixed);
  } else if (namespaces.length > 0) {
    for (const ns of namespaces) {
      if (ns) {
        candidates.push(`${ns}.${rawKey}`);
      }
    }
  }

  // Always include the rawKey as a fallback candidate
  if (!candidates.includes(rawKey)) {
    candidates.push(rawKey);
  }

  return [...new Set(candidates)];
};

/**
 * Check if a key usage involves dynamic string interpolation
 */
export const isDynamicKeyUsage = (
  rawKey: string,
  keyPrefix?: string,
  namespaces: string[] = [],
): boolean =>
  rawKey.includes("${") ||
  Boolean(keyPrefix?.includes("${")) ||
  namespaces.some((ns) => ns.includes("${"));

const escapeRegExp = (str: string): string =>
  str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const escapeCharClass = (str: string): string =>
  str.replace(/[\\\]^-]/g, "\\$&");

/**
 * Compile a template-literal candidate containing `${...}` placeholders into an
 * anchored RegExp where each placeholder matches exactly one key segment
 * (containing no `separator`).
 *
 * Returns `null` if the candidate has no `${...}` placeholder, starts with `${`
 * (which would match the entire key tree), or has an unclosed placeholder.
 */
export const compileTemplateKeyMatcher = (
  candidate: string,
  separator = ".",
): RegExp | null => {
  if (!candidate.includes("${") || candidate.startsWith("${")) {
    return null;
  }

  const segmentPattern =
    separator.length === 1
      ? `[^${escapeCharClass(separator)}]+`
      : separator.length > 1
        ? `(?:(?!${escapeRegExp(separator)}).)+`
        : ".+";

  let pattern = "";
  let i = 0;
  let hasPlaceholder = false;

  while (i < candidate.length) {
    const start = candidate.indexOf("${", i);
    if (start === -1) {
      pattern += escapeRegExp(candidate.slice(i));
      break;
    }

    pattern += escapeRegExp(candidate.slice(i, start));

    let depth = 1;
    let j = start + 2;
    while (j < candidate.length && depth > 0) {
      if (candidate[j] === "{") {
        depth++;
      } else if (candidate[j] === "}") {
        depth--;
      }
      j++;
    }

    if (depth !== 0) {
      return null;
    }

    hasPlaceholder = true;
    pattern += segmentPattern;
    i = j;
  }

  if (!hasPlaceholder) {
    return null;
  }

  return new RegExp(`^${pattern}$`);
};

/**
 * Compile all template-literal candidates in a collection into wildcard RegExps.
 */
export const buildWildcardMatchers = (
  candidates: Iterable<string>,
  separator = ".",
): RegExp[] => {
  const matchers: RegExp[] = [];
  for (const candidate of candidates) {
    const regex = compileTemplateKeyMatcher(candidate, separator);
    if (regex) {
      matchers.push(regex);
    }
  }
  return matchers;
};
