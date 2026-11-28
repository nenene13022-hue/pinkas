export function looksLikeFormula(text: string) {
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  const hebrew = text.match(/[\u0590-\u05FF]/g)?.length ?? 0;
  return latin > 0 && latin >= hebrew;
}
