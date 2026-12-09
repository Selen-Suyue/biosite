(() => {
  "use strict";

  const boot = () => {
    const menu = document.getElementById("mobile-nav");
    const toggle = document.getElementById("main-nav-toggle");
    const mask = document.getElementById("mask");
    const mobile = window.matchMedia("(max-width: 767px)");
    const focusableSelector = 'a[href], button:not([disabled]), [tabindex="0"]';
    let previousFocus = null;

    const isOpen = () => document.body.classList.contains("mobile-nav-on");
    const sync = () => {
      const open = isOpen();
      if (menu) menu.inert = !open;
      menu?.setAttribute("aria-hidden", String(!open));
      toggle?.setAttribute("aria-expanded", String(open));
      mask?.classList.toggle("hide", !open);
    };
    const close = (restoreFocus = true) => {
      const wasOpen = isOpen();
      document.body.classList.remove("mobile-nav-on");
      sync();
      if (wasOpen && restoreFocus) {
        const target = previousFocus?.isConnected && previousFocus !== document.body
          && previousFocus !== document.documentElement && !previousFocus.closest("[inert]")
          && previousFocus.getClientRects().length ? previousFocus : toggle;
        target?.focus({ preventScroll: true });
      }
    };
    const open = () => {
      if (!mobile.matches || !menu) return;
      previousFocus = document.activeElement;
      document.dispatchEvent(new CustomEvent("site:overlay-open", { detail: { name: "navigation" } }));
      document.body.classList.add("mobile-nav-on");
      sync();
      requestAnimationFrame(() => {
        if (isOpen() && !menu.inert) {
          menu.querySelector(".mobile-nav-close, a[href], button")?.focus({ preventScroll: true });
        }
      });
    };

    // Replace the theme's click handlers so every exit uses the same state update.
    toggle?.off?.("click");
    mask?.off?.("click");
    toggle?.addEventListener("click", () => isOpen() ? close() : open());
    mask?.addEventListener("click", () => close());
    menu?.addEventListener("click", (event) => {
      if (event.target.closest(".mobile-nav-close")) close();
      else if (event.target.closest("a[href]")) close(false);
    });
    document.addEventListener("site:overlay-open", (event) => {
      if (event.detail.name !== "navigation") close(false);
    });
    document.addEventListener("keydown", (event) => {
      if (!isOpen() || !menu) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Tab") {
        const items = Array.from(menu.querySelectorAll(focusableSelector))
          .filter((item) => item.getClientRects().length);
        const first = items[0];
        const last = items[items.length - 1];
        if (!menu.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    });
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    mobile.addEventListener("change", () => { if (!mobile.matches) close(false); });
    window.addEventListener("pagehide", () => close(false));
    window.addEventListener("pageshow", (event) => { if (event.persisted) close(false); });
    close(false);
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
