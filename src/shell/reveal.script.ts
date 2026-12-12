export default function reveal(): void {
  const revealing = new Set<Animation>();
  let arrivedInATransition = false;
  const rest = () => {
    for (const animation of revealing) animation.finish();
  };
  addEventListener("pagereveal", (event) => {
    if (!event.viewTransition) return;
    arrivedInATransition = true;
    rest();
  });

  const show = () => {
    try {
      const less = matchMedia("(prefers-reduced-motion: reduce)");
      if (less.matches || arrivedInATransition) return;
      const visible = [...document.querySelectorAll<HTMLElement>(".reveal")].filter((block) => {
        const { top, bottom } = block.getBoundingClientRect();
        return bottom > 0 && top < innerHeight;
      });
      for (const [order, block] of visible.entries()) {
        const animation = block.animate([{ translate: "0 12px" }, { translate: "0 0" }], {
          duration: 350,
          delay: Math.min(order * 40, 120),
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards"
        });
        revealing.add(animation);
        animation.onfinish = animation.oncancel = () => revealing.delete(animation);
      }
      less.addEventListener("change", rest, { once: true });
    } catch {}
  };

  if (document.readyState === "loading") {
    addEventListener("DOMContentLoaded", show, { once: true });
  } else {
    show();
  }
}
