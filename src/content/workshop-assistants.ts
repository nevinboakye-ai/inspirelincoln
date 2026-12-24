/**
 * The students who helped run each workshop, keyed by workshop number, as
 * credited in the post-conference booklet ("With assistance from …").
 */
export const WORKSHOP_ASSISTANTS: Record<number, string[]> = {
  1: ["Nevin Essel Boakye"],
  2: ["Gladys Adjaye", "Nevin Essel Boakye"],
  3: ["Mia Karam", "Tiwajope Obikoya", "Nevin Essel Boakye"],
  4: ["Sedra Saeed", "Nevin Essel Boakye"],
  5: ["Jemimah Omotola", "Emmanuela Okafor", "Nevin Essel Boakye"],
  6: ["Amina Mohammed", "Nevin Essel Boakye"],
};

/** "A", "A and B", "A, B and C". */
export const listNames = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
