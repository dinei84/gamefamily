/**
 * Publica em variáveis CSS a área realmente visível. Com o teclado aberto o iOS não encolhe a página,
 * só a "janela" sobre ela; sem isto o desenho ou o campo de palpite ficariam escondidos.
 */
export function trackVisualViewport(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const update = () => {
    if (viewport.scale > 1.01) return; // zoom de acessibilidade não é teclado
    const { style } = document.documentElement;
    style.setProperty('--visible-height', `${viewport.height}px`);
    style.setProperty('--visible-top', `${viewport.offsetTop}px`);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}
