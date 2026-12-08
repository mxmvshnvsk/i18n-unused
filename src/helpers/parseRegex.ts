/**
 * Transform the escaped string provided into a valid regex
 * @param {string} str
 * @return {RegExp}
 */
export const parseRegex = (str: string): RegExp => {
  const parts = str.split("/");
  return new RegExp(`${parts[1]}`.replace(/\\\\/g, "\\"), parts[2]);
};

/**
 * Extract matched keys from `content` using `matcher`.
 *
 * When `matcher` defines capture groups, returns the first non-empty capture
 * from each match (falling back to the full match if no group matched).
 * When `matcher` has no capture groups, returns the full match string.
 * Never mutates `matcher.lastIndex`.
 */
export const extractRegexMatches = (
  content: string,
  matcher: RegExp,
): string[] => {
  const flags = matcher.flags.includes("g")
    ? matcher.flags
    : `${matcher.flags}g`;
  const regex = new RegExp(matcher.source, flags);
  const results: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex++;
      continue;
    }

    if (match.length > 1) {
      let captured: string | undefined;
      for (let i = 1; i < match.length; i++) {
        if (match[i]) {
          captured = match[i];
          break;
        }
      }
      results.push(captured ?? match[0]);
    } else {
      results.push(match[0]);
    }
  }

  return results;
};
