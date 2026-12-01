/** Primeiro foco da página: pula a navegação direto para o `<main id="conteudo">`. */
export function SkipLink() {
  return (
    <a
      href='#conteudo'
      className='sr-only z-[70] rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3'
    >
      Pular para o conteúdo
    </a>
  );
}
