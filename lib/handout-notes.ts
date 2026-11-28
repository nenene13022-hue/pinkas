/**
 * Conflicts between the lecture summaries and the handout chat
 * (uploads/claude_share.pdf). The question bank uses the handout's final
 * corrected answer when they disagree.
 *
 * Example 7 of the national-accounts handout: the numbers are the same in both
 * sources (Y = 950, Tn = 120, Sb = 120, Yd = 710, Sp = 110, Sg = −80, I = 250).
 * The lecture transcript called that result choice ג. Claude's final correction,
 * after re-reading the handout key, is choice ב. The letter depends on the
 * order of options in the booklet, not on a different calculation.
 *
 * Question 19 in the handout (Y > C + G): choice ה is the best answer, and it
 * is strictly true only when Sb = 0. The other choices are wrong either way.
 * Flagged in l1h-q21.
 *
 * Sources and uses are written two ways. Y + IM = C + G + I + EX is the lecture
 * line. Y + (IM − EX) = C + G + I is the handout line. They are the same
 * identity. Likewise I = SP + SB + SG + (IM − EX) matches
 * SP + SB + SG + IM = I + EX.
 */
export const handoutConflictNote = "example-7-letter";
