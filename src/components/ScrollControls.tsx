import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export function ScrollControls() {
  const [canUp, setCanUp] = useState(false);
  const [canDown, setCanDown] = useState(false);
  const holdRaf = useRef<number | null>(null);
  const holdStarted = useRef<number>(0);

  const update = useCallback(() => {
    const el = document.getElementById("root");
    if (!el) return;
    const overflow = el.scrollHeight - el.clientHeight;
    if (overflow <= 16) {
      setCanUp(false);
      setCanDown(false);
      return;
    }
    setCanUp(el.scrollTop > 8);
    setCanDown(el.scrollTop < overflow - 8);
  }, []);

  useEffect(() => {
    const el = document.getElementById("root");
    if (!el) return;

    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);

    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);

    const mo = new MutationObserver(update);
    mo.observe(el, { childList: true, subtree: true });

    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro.disconnect();
      mo.disconnect();
    };
  }, [update]);

  const stopHold = useCallback(() => {
    if (holdRaf.current !== null) {
      cancelAnimationFrame(holdRaf.current);
      holdRaf.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  function startHold(dir: -1 | 1) {
    stopHold();
    holdStarted.current = performance.now();
    const el = document.getElementById("root");
    if (!el) return;

    const step = () => {
      const elapsed = performance.now() - holdStarted.current;
      // Après 180ms d'appui maintenu, défilement continu fluide
      if (elapsed > 180) {
        el.scrollTop += dir * 14;
      }
      holdRaf.current = requestAnimationFrame(step);
    };
    holdRaf.current = requestAnimationFrame(step);
  }

  function handleClick(dir: -1 | 1) {
    const elapsed = performance.now() - holdStarted.current;
    // Si c'était un clic rapide (< 220ms), on fait un saut fluide
    if (elapsed < 220) {
      const el = document.getElementById("root");
      if (el) {
        el.scrollBy({ top: dir * 420, behavior: "smooth" });
      }
    }
  }

  if (!canUp && !canDown) return null;

  return (
    <div
      className="fixed right-5 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1.5 rounded-full p-1 bg-white/85 dark:bg-[#081c21]/85 border border-sky-300/60 dark:border-sky-500/35 shadow-lg backdrop-blur-md opacity-45 hover:opacity-100 transition-opacity"
      aria-label="Contrôles de défilement"
    >
      <button
        type="button"
        disabled={!canUp}
        onPointerDown={() => startHold(-1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onClick={() => handleClick(-1)}
        title="Monter (cliquer ou maintenir)"
        aria-label="Monter la page"
        className="h-8 w-8 rounded-full grid place-items-center text-sky-700 dark:text-sky-300 hover:bg-sky-100/80 dark:hover:bg-sky-900/60 disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
      >
        <ChevronUp className="h-4 w-4" />
      </button>
      <button
        type="button"
        disabled={!canDown}
        onPointerDown={() => startHold(1)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onClick={() => handleClick(1)}
        title="Descendre (cliquer ou maintenir)"
        aria-label="Descendre la page"
        className="h-8 w-8 rounded-full grid place-items-center text-sky-700 dark:text-sky-300 hover:bg-sky-100/80 dark:hover:bg-sky-900/60 disabled:opacity-25 disabled:pointer-events-none cursor-pointer transition-colors"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}
