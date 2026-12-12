export default function drift(
  element: HTMLElement,
  query: string,
  tile: number,
  far: number,
  near: number
) {
  // A scroll timeline on the fixed layers keeps Firefox rendering even at rest.
  const motion = matchMedia(query);
  let frame = 0;
  const update = () => {
    frame = 0;
    // Safari can report negative offsets during overscroll at the top.
    const y = Math.max(0, scrollY);
    element.style.setProperty("--far", `${-((y / far) % tile)}px`);
    element.style.setProperty("--near", `${-((y / near) % tile)}px`);
  };
  const scroll = () => {
    frame ||= requestAnimationFrame(update);
  };
  const toggle = () => {
    removeEventListener("scroll", scroll);
    cancelAnimationFrame(frame);
    frame = 0;
    if (motion.matches) {
      element.dataset.drift = "";
      update();
      addEventListener("scroll", scroll, { passive: true });
    } else delete element.dataset.drift;
  };
  toggle();
  motion.addEventListener("change", toggle);
}
