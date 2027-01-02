const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

export function shortWords(text, count = 2) {
  if (typeof text !== "string") return undefined;
  const words = text.trim();
  if (!words) return undefined;
  const short = [...sentences.segment(words)].slice(0, count).map(({ segment }) => segment).join("").replace(/\s+/gu, " ").trim();
  const letters = Array.from(short);
  if (letters.length <= 200) return short;
  const limit = letters.slice(0, 199).join("");
  return (limit.replace(/\s+\S*$/u, "") || limit) + "…";
}
