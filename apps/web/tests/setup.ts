import "@testing-library/jest-dom/vitest";

// Monaco and React Flow both probe layout/canvas APIs that jsdom doesn't
// implement. Stub the ones our components touch so smoke tests can mount
// them without a real browser.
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

  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    value: 800,
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    value: 600,
  });
}
