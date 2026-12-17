/** How many overview rows would resume if the limit hit now. */
export const countOn = (rows: readonly { off: boolean }[]): number => rows.filter((row) => !row.off).length;
