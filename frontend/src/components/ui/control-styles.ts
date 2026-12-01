// Base dos controles de texto. O DS não documenta inputs (§4 do DS); a composição usa o vocabulário
// dele: pílula/rounded-xl, borda white/10 → /20 no hover, fundo white/[0.03], foco brand-400.
export const controlClasses =
  'w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-fg transition-colors outline-none placeholder:text-white/50 hover:border-white/20 focus-visible:border-brand-400/60 focus-visible:ring-2 focus-visible:ring-focus/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger/70 aria-invalid:focus-visible:ring-danger/30';
