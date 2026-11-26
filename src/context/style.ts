import { z } from "zod";

export const stylePreferencesSchema = z
  .object({
    language: z.enum(["auto", "en", "tr", "mixed"]).default("auto"),
    lowercase: z.boolean().default(true),
    brevity: z.enum(["concise", "balanced", "detailed"]).default("concise"),
    humor: z.enum(["subtle", "none", "playful"]).default("subtle"),
    technicalPrecision: z.boolean().default(true),
    emojis: z.enum(["avoid", "occasional", "frequent"]).default("avoid"),
    hashtags: z.enum(["avoid", "occasional"]).default("avoid"),
    commonTopics: z
      .array(z.string().min(1).max(100))
      .default([
        "AI agents",
        "agent harnesses",
        "personal AI agents",
        "agent-native interfaces",
        "MCP",
        "context engineering",
        "startup culture",
        "AI infrastructure",
        "developer tools",
        "software architecture",
        "research",
        "venture capital",
        "internet culture",
      ]),
  })
  .catchall(z.unknown());

export const styleExampleSchema = z.object({
  text: z.string().min(1).max(10_000),
  source: z.enum(["synthetic", "user_provided"]),
});

export const styleProfileSchema = z.object({
  styleVersion: z.string().min(1).max(32),
  rules: z.array(z.string().min(1).max(2_000)),
  preferences: stylePreferencesSchema,
  examples: z.array(styleExampleSchema),
  source: z.enum(["default", "markdown"]),
});

export type StyleProfile = z.infer<typeof styleProfileSchema>;
export type StylePreferences = z.infer<typeof stylePreferencesSchema>;

const DEFAULT_RULES = [
  "Use the requested language; for explanations, prefer the conversation language.",
  "Prefer lowercase English where it sounds natural.",
  "Use a casual internet-native voice and stay concise unless a longer argument is requested.",
  "Avoid corporate or marketing language, generic AI writing patterns, and repetitive sentence structures.",
  "Prefer observations and a fresh angle over a generic summary.",
  "Use dry humor or subtle irony only when it fits; do not force jokes.",
  "Use Turkish-English mixing only when requested or clearly appropriate.",
  "Preserve technical precision and do not force capitalization that conflicts with the user's style.",
  "Avoid excessive emojis, unnecessary hashtags, engagement bait, and generic motivational statements.",
  "Do not automatically agree with the original author.",
  "Do not fabricate personal experiences or claim the user built something without evidence.",
];

const DEFAULT_EXAMPLES = [
  "the best interface for an agent might be no interface at all",
  "we spent decades building interfaces for humans just to spend the next decade removing them",
  "i think the interesting part is what happens around the model, not just inside it",
];

interface MarkdownSection {
  title: string;
  lines: string[];
}

function sectionsOf(markdown: string): MarkdownSection[] {
  const sections: MarkdownSection[] = [];
  let current: MarkdownSection = { title: "", lines: [] };
  sections.push(current);

  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/);
    if (heading) {
      current = { title: heading[1]!.trim().toLowerCase(), lines: [] };
      sections.push(current);
    } else {
      current.lines.push(line);
    }
  }
  return sections;
}

function rulesFromMarkdown(sections: MarkdownSection[]): string[] {
  const ruleSections = sections.filter(({ title }) =>
    /\b(rules?|guidelines?|style|writing)\b/.test(title),
  );
  const rules: string[] = [];
  for (const section of ruleSections) {
    for (const line of section.lines) {
      const bullet = line.match(/^\s*(?:[-*+]\s+|\d+[.)]\s+)(.+?)\s*$/);
      if (bullet && bullet[1]!.trim()) rules.push(bullet[1]!.trim());
    }
  }
  return rules.length > 0 ? rules : [...DEFAULT_RULES];
}

function examplesFromMarkdown(sections: MarkdownSection[]):
  Array<z.infer<typeof styleExampleSchema>> {
  const exampleSections = sections.filter(({ title }) =>
    /\b(example|sample)s?\b/.test(title),
  );
  if (exampleSections.length === 0) {
    return DEFAULT_EXAMPLES.map((text) => ({ text, source: "synthetic" as const }));
  }

  return exampleSections.flatMap((section) => {
    const joined = section.lines.join("\n");
    const source = /synthetic|illustrative/i.test(section.title)
      ? ("synthetic" as const)
      : ("user_provided" as const);
    return [...joined.matchAll(/```[^\n]*\n([\s\S]*?)```/g)]
      .map((match) => match[1]!.trim())
      .filter(Boolean)
      .map((text) => ({ text, source }));
  });
}

/** Load an editable Markdown profile and optional JSON preferences. */
export function parseStyle(
  markdown: string,
  preferences?: unknown,
): StyleProfile {
  if (typeof markdown !== "string") {
    throw new Error("Style profile must be Markdown text");
  }

  const sections = sectionsOf(markdown);
  const versionMatch = markdown.match(
    /^\s*(?:styleVersion|style-version|style_version)\s*:\s*["']?([^\s"']+)/im,
  );
  const styleVersion = versionMatch?.[1] ?? "1";
  const parsedPreferences = stylePreferencesSchema.safeParse(preferences ?? {});
  if (!parsedPreferences.success) {
    throw new Error("Invalid style preferences");
  }

  const parsed = styleProfileSchema.safeParse({
    styleVersion,
    rules: rulesFromMarkdown(sections),
    preferences: parsedPreferences.data,
    examples: examplesFromMarkdown(sections),
    source: markdown.trim() ? "markdown" : "default",
  });
  if (!parsed.success) throw new Error("Style profile is invalid");
  return parsed.data;
}
