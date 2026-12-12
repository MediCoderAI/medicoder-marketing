// Zoom the same note into its place beside the headline. The letter sizes are
// proportional to the paper width, so the lines stay intact throughout the move.
function revealHero(hero: HTMLElement, paper: HTMLElement) {
  const start = paper.getBoundingClientRect();
  document.documentElement.classList.remove("intro-playing");
  const end = paper.getBoundingClientRect();
  const x = start.left - end.left;
  const y = start.top - end.top;
  paper.animate([
    { transformOrigin: "top left", transform: `translate(${x}px, ${y}px) scale(${start.width / end.width})` },
    { transformOrigin: "top left", transform: "none" },
  ], { duration: 900, easing: "cubic-bezier(.65,0,.15,1)" });
  hero.classList.add("go");

  document.querySelector("#site-header .brand")?.animate(
    [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }],
    { duration: 540, delay: 230, easing: "steps(14)", fill: "backwards" },
  );
  document.querySelectorAll("#site-header .bar > :not(.brand)").forEach((item) => {
    item.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 450, duration: 450, fill: "backwards" });
  });
}

export function setupClinicalIntro(hero: HTMLElement) {
  const root = document.documentElement;
  const paper = hero.querySelector<HTMLElement>(".paper")!;
  const sample = hero.querySelector<HTMLElement>(".sample")!;
  const replay = sample.querySelector<HTMLButtonElement>(".replay")!;
  const chars = Array.from(paper.querySelectorAll<HTMLElement>(".c"));
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame: number;
  let timer: number;

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    sample.classList.remove("reading");
    paper.querySelectorAll("[data-glyph]").forEach((el) => el.removeAttribute("data-glyph"));
  }

  function read(done: () => void) {
    stop();
    sample.classList.add("reading");
    chars.forEach((el) => el.classList.remove("read"));
    paper.querySelectorAll(".hit").forEach((el) => el.classList.remove("hit"));
    let settled = 0;
    const start = performance.now();
    function tick(now: number) {
      const elapsed = Math.max(0, now - start);
      const head = Math.min(chars.length, Math.floor(elapsed / 23));
      while (settled < head) {
        const char = chars[settled++];
        delete char.dataset.glyph;
        char.classList.add("read");
        const phrase = char.closest(".ph");
        if (phrase && !phrase.contains(chars[settled] ?? null)) phrase.classList.add("hit");
      }

      // Only the moving edge is visible until each character settles.
      for (let i = head; i < Math.min(head + 4, chars.length); i++) {
        const glyphs = /[il.]/.test(chars[i].textContent ?? "") ? "1:/" : "0123456789ACDEGHNRT";
        chars[i].dataset.glyph = glyphs[(i * 7 + Math.floor(elapsed / 42)) % glyphs.length];
      }
      if (head < chars.length) frame = requestAnimationFrame(tick);
      else timer = window.setTimeout(done, 460);
    }
    frame = requestAnimationFrame(tick);
  }

  const listeners = new AbortController();
  const { signal } = listeners;
  function skip() {
    listeners.abort();
    stop();
    root.classList.remove("intro-playing");
    replay.disabled = false;
  }

  replay.addEventListener("click", () => read(stop));
  motion.addEventListener("change", skip);
  if (!root.classList.contains("intro-playing")) return skip();

  hero.querySelector(".intro")!.addEventListener("click", skip, { signal });
  // A scroll event can also come from browser restoration or a layout shift.
  window.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && event.deltaY !== 0) skip();
  }, { signal, passive: true });
  let touchStart: number | undefined;
  window.addEventListener("touchstart", (event) => {
    touchStart = event.touches.length === 1 ? event.touches[0].clientY : undefined;
  }, { signal, passive: true });
  window.addEventListener("touchmove", (event) => {
    if (touchStart !== undefined && event.touches.length === 1 &&
        Math.abs(event.touches[0].clientY - touchStart) > 8) skip();
  }, { signal, passive: true });
  window.addEventListener("keydown", (event) => {
    if (["Escape", "Tab", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) skip();
  }, { signal });

  read(async () => {
    listeners.abort();
    stop();
    revealHero(hero, paper);
    // Wait for both the zoom and the result fade, including cancelled animations.
    const handoff = sample.getAnimations({ subtree: true });
    await Promise.allSettled(handoff.map((animation) => animation.finished));
    replay.disabled = false;
  });
  document.dispatchEvent(new Event("intro:ready"));
}
