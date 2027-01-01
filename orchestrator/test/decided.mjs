export const SECTIONS = {
  Decision: "Keep one table.",
  Why: "It is the simplest.",
  Options: "### One table\nAgainst a stranger: nothing new is exposed.\n\n### Two tables\nAgainst a stranger: the same.",
  "Must follow": "Store cards in one table.\nCheck the owner on every read.",
  "Can be removed": "The old cache.",
  Undo: "One migration.",
  "How it is checked": "Read somebody else's card and see it refused.",
};

export function answer(sections = SECTIONS, last = "RESULT: DECIDED") {
  return [...Object.entries(sections).map(([name, text]) => `## ${name}\n\n${text}`), last].join("\n\n");
}

export const DECIDES = { when: "^# Architect", result: answer() };
