import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PAGE_SCOUT_MAX_CONTENT_CHARS } from "./page_scout_change.ts";
import { evaluatePhaseBChild } from "./page_scout_subpage.ts";

const ROOT = "https://proofsandprompts.com/";

Deno.test("oversized archive child (e.g. /all-posts) is skipped cleanly instead of throwing", () => {
  const bigArchive = "Post summary paragraph with enough words. ".repeat(4200);
  const decision = evaluatePhaseBChild({
    rootUrl: ROOT,
    requestedUrl: "https://proofsandprompts.com/all-posts",
    scrape: {
      markdown: bigArchive,
      title: "All Posts",
      status_code: 200,
      source_url: "https://proofsandprompts.com/all-posts",
    },
  });
  assertEquals(decision.action, "skip_oversized");
  if (decision.action === "skip_oversized") {
    assertEquals(decision.effectiveUrl, "https://proofsandprompts.com/all-posts");
    assertEquals(decision.charCount > PAGE_SCOUT_MAX_CONTENT_CHARS, true);
  }
});

Deno.test("oversized link-only navigation child is classified as navigation_shape before size check", () => {
  const navLinks = Array.from(
    { length: 2500 },
    (_, i) => `[Item ${i}](https://proofsandprompts.com/2026/11/12/post-number-${i})`,
  ).join("\n");
  const decision = evaluatePhaseBChild({
    rootUrl: ROOT,
    requestedUrl: "https://proofsandprompts.com/index-links",
    scrape: {
      markdown: navLinks,
      title: "Links",
      status_code: 200,
      source_url: "https://proofsandprompts.com/index-links",
    },
  });
  assertEquals(decision, {
    action: "skip_navigation",
    reason: "navigation_shape",
    effectiveUrl: "https://proofsandprompts.com/index-links",
  });
});

Deno.test("out-of-scope redirect takes precedence over oversize check", () => {
  const bigBody = "x".repeat(PAGE_SCOUT_MAX_CONTENT_CHARS + 500);
  const decision = evaluatePhaseBChild({
    rootUrl: "https://example.test/news",
    requestedUrl: "https://example.test/news/story",
    scrape: {
      markdown: bigBody,
      title: "External",
      status_code: 200,
      source_url: "https://other.example/archive",
    },
  });
  assertEquals(decision, {
    action: "skip_out_of_scope",
    effectiveUrl: "https://other.example/archive",
  });
});

Deno.test("invalid target HTTP status returns skip_invalid", () => {
  const decision = evaluatePhaseBChild({
    rootUrl: ROOT,
    requestedUrl: "https://proofsandprompts.com/2026/11/12/missing",
    scrape: {
      markdown: "Not Found",
      status_code: 404,
      source_url: "https://proofsandprompts.com/2026/11/12/missing",
    },
  });
  assertEquals(decision.action, "skip_invalid");
});

Deno.test("in-scope article child within the 150k limit proceeds", () => {
  const articleBody = "Paragraph text about mathematical proofs and prompts. ".repeat(40);
  const decision = evaluatePhaseBChild({
    rootUrl: ROOT,
    requestedUrl: "https://proofsandprompts.com/2026/11/12/sharing-two-worries-about-ai/",
    scrape: {
      markdown: articleBody,
      title: "Sharing two worries about AI",
      status_code: 200,
      source_url: "https://proofsandprompts.com/2026/11/12/sharing-two-worries-about-ai/",
    },
  });
  assertEquals(decision.action, "process");
  if (decision.action === "process") {
    assertEquals(
      decision.effectiveUrl,
      "https://proofsandprompts.com/2026/11/12/sharing-two-worries-about-ai",
    );
  }
});

Deno.test("oversized dated article child is also skipped as oversized rather than crashing the index run", () => {
  const hugeArticle = "Detailed mathematical exposition sentence. ".repeat(4500);
  const decision = evaluatePhaseBChild({
    rootUrl: ROOT,
    requestedUrl: "https://proofsandprompts.com/2026/11/12/very-long-monograph",
    scrape: {
      markdown: hugeArticle,
      title: "Very long monograph",
      status_code: 200,
      source_url: "https://proofsandprompts.com/2026/11/12/very-long-monograph",
    },
  });
  assertEquals(decision.action, "skip_oversized");
});
