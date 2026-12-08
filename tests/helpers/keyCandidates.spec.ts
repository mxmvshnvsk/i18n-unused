import {
  buildKeyCandidates,
  isDynamicKeyUsage,
  compileTemplateKeyMatcher,
  buildWildcardMatchers,
} from "../../src/helpers/keyCandidates";

describe("keyCandidates helper", () => {
  describe("buildKeyCandidates", () => {
    it("generates candidates with namespace and keyPrefix", () => {
      const candidates = buildKeyCandidates("submit", "login", ["auth"]);
      expect(candidates).toEqual([
        "auth.login.submit",
        "login.submit",
        "submit",
      ]);
    });

    it("generates candidates with multiple namespaces", () => {
      const candidates = buildKeyCandidates("save", "buttons", [
        "common",
        "auth",
      ]);
      expect(candidates).toEqual([
        "common.buttons.save",
        "auth.buttons.save",
        "buttons.save",
        "save",
      ]);
    });

    it("generates candidates with keyPrefix only (no namespace)", () => {
      const candidates = buildKeyCandidates("title", "header");
      expect(candidates).toEqual(["header.title", "title"]);
    });

    it("generates candidates with namespace only (no keyPrefix)", () => {
      const candidates = buildKeyCandidates("submit", undefined, ["auth"]);
      expect(candidates).toEqual(["auth.submit", "submit"]);
    });

    it("handles empty or falsy namespace elements gracefully", () => {
      const candidates = buildKeyCandidates("save", "buttons", ["", "auth"]);
      expect(candidates).toEqual(["auth.buttons.save", "buttons.save", "save"]);
    });

    it("handles namespace without keyPrefix having empty elements", () => {
      const candidates = buildKeyCandidates("save", undefined, ["", "auth"]);
      expect(candidates).toEqual(["auth.save", "save"]);
    });

    it("handles undefined keyPrefix and empty namespaces list", () => {
      const candidates = buildKeyCandidates("rawKey", undefined, []);
      expect(candidates).toEqual(["rawKey"]);
    });

    it("generates candidates for inline colon-separated namespaces (e.g. file:my.translation.key)", () => {
      const candidates = buildKeyCandidates("file:my.translation.key");
      expect(candidates).toEqual([
        "file.my.translation.key",
        "my.translation.key",
        "file:my.translation.key",
      ]);
    });

    it("generates candidates for inline colon-separated namespaces with keyPrefix", () => {
      const candidates = buildKeyCandidates("auth:submit", "login");
      expect(candidates).toEqual([
        "auth.login.submit",
        "auth.submit",
        "login.submit",
        "submit",
        "login.auth:submit",
        "auth:submit",
      ]);
    });
  });

  describe("isDynamicKeyUsage", () => {
    it("detects dynamic interpolation in raw key", () => {
      expect(isDynamicKeyUsage("items.${id}", "login", ["auth"])).toBe(true);
    });

    it("detects dynamic interpolation in keyPrefix", () => {
      expect(isDynamicKeyUsage("submit", "items.${category}", ["auth"])).toBe(
        true,
      );
    });

    it("detects dynamic interpolation in namespace", () => {
      expect(isDynamicKeyUsage("submit", "login", ["auth.${section}"])).toBe(
        true,
      );
    });

    it("returns false for static keys", () => {
      expect(isDynamicKeyUsage("submit", "login", ["auth"])).toBe(false);
    });
  });

  describe("compileTemplateKeyMatcher", () => {
    it("matches a single key segment for ${...} placeholders", () => {
      const re = compileTemplateKeyMatcher("fields.steps.${type}.name");
      expect(re).not.toBeNull();
      expect(re?.test("fields.steps.foo.name")).toBe(true);
      expect(re?.test("fields.steps.bar_baz.name")).toBe(true);
      expect(re?.test("fields.steps.foo.bar.name")).toBe(false);
      expect(re?.test("fields.steps..name")).toBe(false);
      expect(re?.test("prefix.fields.steps.foo.name")).toBe(false);
      expect(re?.test("fields.steps.foo.name.extra")).toBe(false);
    });

    it("supports multiple placeholders", () => {
      const re = compileTemplateKeyMatcher("a.${x}.${y}.b");
      expect(re?.test("a.one.two.b")).toBe(true);
      expect(re?.test("a.one.b")).toBe(false);
      expect(re?.test("a.one.two.three.b")).toBe(false);
    });

    it("ignores candidates that start with ${", () => {
      expect(compileTemplateKeyMatcher("${x}")).toBeNull();
      expect(compileTemplateKeyMatcher("${x}.name")).toBeNull();
    });

    it("returns null for static candidates without placeholders", () => {
      expect(compileTemplateKeyMatcher("fields.steps.foo.name")).toBeNull();
    });

    it("escapes regex metacharacters in literal parts", () => {
      const re = compileTemplateKeyMatcher("price($).${tier}.value+tax[0]");
      expect(re?.test("price($).gold.value+tax[0]")).toBe(true);
      expect(re?.test("priceX$X.gold.value+tax[0]")).toBe(false);
      expect(re?.test("price($).gold.silver.value+tax[0]")).toBe(false);
    });

    it("respects custom translationSeparator", () => {
      const re = compileTemplateKeyMatcher("fields/${type}/name", "/");
      expect(re?.test("fields/foo/name")).toBe(true);
      expect(re?.test("fields/foo/bar/name")).toBe(false);
      expect(re?.test("fields/foo.bar/name")).toBe(true);
    });

    it("respects multi-character translationSeparator", () => {
      const re = compileTemplateKeyMatcher("fields::${type}::name", "::");
      expect(re?.test("fields::foo::name")).toBe(true);
      expect(re?.test("fields::foo::bar::name")).toBe(false);
    });

    it("handles nested braces inside placeholders", () => {
      const re = compileTemplateKeyMatcher("fields.${fn({ a: 1 })}.name");
      expect(re?.test("fields.foo.name")).toBe(true);
      expect(re?.test("fields.foo.bar.name")).toBe(false);
    });

    it("returns null for unclosed placeholders", () => {
      expect(compileTemplateKeyMatcher("fields.${unclosed")).toBeNull();
    });
  });

  describe("buildWildcardMatchers", () => {
    it("compiles only valid dynamic candidates", () => {
      const matchers = buildWildcardMatchers([
        "static.key",
        "${dynamicOnly}",
        "fields.steps.${type}.name",
      ]);
      expect(matchers).toHaveLength(1);
      expect(matchers[0].test("fields.steps.kyc.name")).toBe(true);
    });
  });
});
