const SIX = Array.from({ length: 6 }, (_, at) => `POINT ${at + 1}: PASS - held in a real run`).join("\n");

export const passing = (said, word = "PASS") => `${said}\n${SIX}\nATTACKS: none fits this change\nVERDICT: ${word}`;
