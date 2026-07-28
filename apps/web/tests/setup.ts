import "@testing-library/jest-dom/vitest";

// Layout stubs for component tests that mount under happy-dom.
if (typeof window !== "undefined") {
  window.ResizeObserver =
    window.ResizeObserver ??
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function scrollTo() {};
  }
}
