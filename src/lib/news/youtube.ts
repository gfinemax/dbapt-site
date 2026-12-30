const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeVideoId(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const input = value.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(input)) return input;

  try {
    const url = new URL(input.startsWith("http") ? input : `https://${input}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    let candidate = "";
    if (host === "youtu.be") candidate = url.pathname.split("/").filter(Boolean)[0] || "";
    if (host === "youtube.com" || host === "m.youtube.com") {
      candidate = url.searchParams.get("v") || "";
      if (!candidate) {
        const parts = url.pathname.split("/").filter(Boolean);
        if (["shorts", "embed", "live"].includes(parts[0])) candidate = parts[1] || "";
      }
    }
    return YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function getYouTubeEmbedUrl(videoId: string) {
  if (!YOUTUBE_VIDEO_ID_PATTERN.test(videoId)) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
}

export const BODY_YOUTUBE_TAG = "div[data-notice-youtube]";
export const YOUTUBE_FRAME_ALLOW =
  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
export const BODY_YOUTUBE_PLAYER_CLASS =
  "mx-auto my-4 aspect-video w-full max-w-[640px] overflow-hidden rounded-2xl border border-stone-surface bg-black";

export function isYouTubeVideoId(value: unknown): value is string {
  return typeof value === "string" && YOUTUBE_VIDEO_ID_PATTERN.test(value);
}

export function bodyYouTubeBlocks() {
  return /<div\s+data-notice-youtube=(["'])([A-Za-z0-9_-]{11})\1\s*>\s*<\/div>/gi;
}

export function withLegacyBodyYouTube(content: string, videoId?: string | null) {
  if (!isYouTubeVideoId(videoId) || bodyYouTubeBlocks().test(content)) return content;

  const block = `<div data-notice-youtube="${videoId}"></div>`;
  const matchingParagraph = Array.from(content.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/gi)).find(([paragraph]) =>
    Array.from(paragraph.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1/gi)).some(([, , href]) =>
      /^https?:\/\//i.test(href) && parseYouTubeVideoId(href.replace(/&amp;|&#38;|&#x26;/gi, "&")) === videoId,
    ),
  );
  const position = matchingParagraph ? matchingParagraph.index + matchingParagraph[0].length : content.length;
  return content.slice(0, position) + block + content.slice(position);
}
