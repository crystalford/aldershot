/** A video on the list of the person's computer to be measured, and not to be put anywhere (src/film-rhythm-store.ts): kept under this, as a shot's is under its section. */
export const rhythmSection = (id: string): string => `rhythm-${id}`;
export const isRhythmJob = (section: string): boolean => section.startsWith("rhythm-");
