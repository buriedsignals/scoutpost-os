import {
  PAGE_SCOUT_MAX_CONTENT_CHARS,
  type PageResponseInput,
  type PageResponseValidation,
  validatePageResponse,
} from "./page_scout_change.ts";
import { isLikelyArticleUrl, isStrictChildUrl } from "./subpage-filter.ts";
import { canonicalizeWebMarkdown } from "./web_content_canonical.ts";

export type PhaseBChildDecision =
  | {
    action: "process";
    effectiveUrl: string;
    validation: PageResponseValidation;
  }
  | {
    action: "skip_invalid";
    reason: string;
    statusCode?: unknown;
  }
  | {
    action: "skip_out_of_scope";
    effectiveUrl: string;
  }
  | {
    action: "skip_navigation";
    reason: "navigation_shape" | "no_article_body";
    effectiveUrl: string;
  }
  | {
    action: "skip_oversized";
    effectiveUrl: string;
    charCount: number;
  };

function cleanSubpageTitle(title: string | null): string {
  return (title ?? "")
    .replace(/\s+/g, " ")
    .replace(/\s+[-|]\s+[^-|]+$/, "")
    .trim()
    .slice(0, 180);
}

export function isLikelyArticleDocument(
  markdown: string,
  title: string | null,
): boolean {
  const clean = markdown
    .replace(/\[[^\]]+\]\([^)]+\)/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#*_>`~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = clean ? clean.split(/\s+/).length : 0;
  const linkCount = (markdown.match(/\[[^\]]+\]\([^)]+\)/g) ?? []).length;
  if (words >= 120) return true;
  if (cleanSubpageTitle(title) && words >= 50 && linkCount <= 12) return true;
  return false;
}

export function looksLikeNavigationDocument(markdown: string): boolean {
  const linkCount = (markdown.match(/\[[^\]]+\]\([^)]+\)/g) ?? []).length;
  const wordCount = markdown.replace(/\[[^\]]+\]\([^)]+\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return linkCount >= 10 && wordCount < 160;
}

function chooseSubpageSourceUrl(
  scrapeSourceUrl: string | null | undefined,
  requestedSubUrl: string,
): string {
  const source = scrapeSourceUrl?.trim();
  return source || requestedSubUrl;
}

function normalizeComparableUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/**
 * Evaluate whether a scraped Phase B child page should be processed or skipped.
 *
 * Scope and document-shape checks run before the 150k-character gate so
 * redirects and short-text navigation shells retain their exact skip reasons.
 * Oversized children are skipped (with URL + length metadata) rather than
 * failing the whole index scout run.
 */
export function evaluatePhaseBChild(input: {
  rootUrl: string;
  requestedUrl: string;
  scrape: PageResponseInput & { markdown?: string | null; title?: string | null };
}): PhaseBChildDecision {
  const validation = validatePageResponse(input.scrape);
  if (!validation.valid) {
    return {
      action: "skip_invalid",
      reason: validation.message ?? "invalid page response",
      statusCode: input.scrape.status_code,
    };
  }

  const chosenUrl = chooseSubpageSourceUrl(
    input.scrape.source_url,
    input.requestedUrl,
  );
  const effectiveUrl = normalizeComparableUrl(chosenUrl) ?? chosenUrl;
  if (!isStrictChildUrl(effectiveUrl, input.rootUrl)) {
    return {
      action: "skip_out_of_scope",
      effectiveUrl,
    };
  }

  const markdown = input.scrape.markdown ?? "";
  const deterministicArticle = isLikelyArticleUrl(effectiveUrl) ||
    isLikelyArticleUrl(input.requestedUrl);

  if (!deterministicArticle && looksLikeNavigationDocument(markdown)) {
    return {
      action: "skip_navigation",
      reason: "navigation_shape",
      effectiveUrl,
    };
  }

  if (
    !deterministicArticle &&
    !isLikelyArticleDocument(markdown, input.scrape.title ?? null)
  ) {
    return {
      action: "skip_navigation",
      reason: "no_article_body",
      effectiveUrl,
    };
  }

  const charCount = canonicalizeWebMarkdown(markdown).length;
  if (charCount > PAGE_SCOUT_MAX_CONTENT_CHARS) {
    return {
      action: "skip_oversized",
      effectiveUrl,
      charCount,
    };
  }

  return {
    action: "process",
    effectiveUrl,
    validation,
  };
}
