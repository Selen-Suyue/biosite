(() => {
  const walls = Array.from(document.querySelectorAll("[data-photo-wall]"));
  if (!walls.length) return;

  const reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let lightbox = null;
  let activeItems = [];
  let activeIndex = 0;
  let lastTrigger = null;

  function ensureLightbox() {
    if (lightbox) return lightbox;
    const el = document.createElement("div");
    el.className = "photo-wall-lightbox";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "查看大图");
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = [
      '<button type="button" class="photo-wall-lightbox-close" data-lb-close aria-label="关闭大图">×</button>',
      '<button type="button" class="photo-wall-lightbox-nav photo-wall-lightbox-prev" data-lb-prev aria-label="上一张">‹</button>',
      '<div class="photo-wall-lightbox-stage">',
      '  <img class="photo-wall-lightbox-img" data-lb-img alt="" />',
      '  <div class="photo-wall-lightbox-bar">',
      '    <p class="photo-wall-lightbox-caption" data-lb-caption></p>',
      '    <span class="photo-wall-lightbox-counter" data-lb-counter></span>',
      "  </div>",
      "</div>",
      '<button type="button" class="photo-wall-lightbox-nav photo-wall-lightbox-next" data-lb-next aria-label="下一张">›</button>',
    ].join("");

    document.body.appendChild(el);

    el.addEventListener("click", (event) => {
      if (event.target === el || event.target.closest("[data-lb-close]")) {
        closeLightbox();
      } else if (event.target.closest("[data-lb-prev]")) {
        stepLightbox(-1);
      } else if (event.target.closest("[data-lb-next]")) {
        stepLightbox(1);
      }
    });

    document.addEventListener("keydown", (event) => {
      if (!lightbox || !lightbox.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepLightbox(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepLightbox(1);
      }
    });

    lightbox = el;
    return lightbox;
  }

  function renderLightbox() {
    if (!lightbox || !activeItems.length) return;
    const item = activeItems[activeIndex];
    const img = lightbox.querySelector("[data-lb-img]");
    const cap = lightbox.querySelector("[data-lb-caption]");
    const counter = lightbox.querySelector("[data-lb-counter]");
    img.src = item.full;
    img.alt = item.caption || `照片 ${activeIndex + 1}`;
    cap.textContent = item.caption || "";
    counter.textContent = `${activeIndex + 1} / ${activeItems.length}`;
  }

  function openLightbox(items, index, trigger) {
    activeItems = items;
    activeIndex = ((index % items.length) + items.length) % items.length;
    lastTrigger = trigger || null;
    const lb = ensureLightbox();
    renderLightbox();
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    document.body.classList.add("photo-wall-lightbox-open");
    const closeBtn = lb.querySelector("[data-lb-close]");
    if (closeBtn) closeBtn.focus();
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.classList.remove("photo-wall-lightbox-open");
    if (lastTrigger && typeof lastTrigger.focus === "function") {
      lastTrigger.focus();
    }
    lastTrigger = null;
  }

  function stepLightbox(delta) {
    if (!activeItems.length) return;
    activeIndex = ((activeIndex + delta) % activeItems.length + activeItems.length) % activeItems.length;
    renderLightbox();
  }

  walls.forEach((wall) => {
    const viewport = wall.querySelector("[data-pw-viewport]");
    const track = wall.querySelector("[data-pw-track]");
    const primaryGroup = wall.querySelector("[data-pw-group]");
    const toggleBtn = wall.querySelector("[data-pw-toggle]");
    const prevBtn = wall.querySelector("[data-pw-prev]");
    const nextBtn = wall.querySelector("[data-pw-next]");
    if (!viewport || !track || !primaryGroup) return;

    const primaryButtons = Array.from(primaryGroup.querySelectorAll("[data-pw-open]"));
    const items = primaryButtons.map((btn) => ({
      full: btn.dataset.pwFull || "",
      caption: btn.dataset.pwCaption || "",
    }));

    wall.classList.add("is-js-enhanced");

    const SPEED = 38; // px per second
    let offset = 0;
    let targetBoost = 0;
    let userPaused = reducedMotion;
    let hoverPaused = false;
    let focusPaused = false;
    let dragging = false;
    let movedDuringDrag = false;
    let dragStartX = 0;
    let dragStartOffset = 0;
    let lastTime = 0;

    function getLoopWidth() {
      return primaryGroup.getBoundingClientRect().width;
    }

    function wrapOffset(val, loopWidth) {
      if (loopWidth <= 0) return 0;
      return ((val % loopWidth) + loopWidth) % loopWidth;
    }

    function applyTransform() {
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    }

    function syncToggleUI() {
      wall.classList.toggle("is-paused", userPaused);
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-pressed", String(userPaused));
        toggleBtn.setAttribute("aria-label", userPaused ? "继续滚动" : "暂停滚动");
        toggleBtn.textContent = userPaused ? "播放" : "暂停";
      }
    }

    syncToggleUI();

    function step(now) {
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const loopWidth = getLoopWidth();
      if (loopWidth > 0) {
        if (!dragging) {
          if (Math.abs(targetBoost) > 0.4) {
            const move = targetBoost * Math.min(1, dt * 9);
            offset += move;
            targetBoost -= move;
          } else {
            targetBoost = 0;
            const lightboxOpen = Boolean(lightbox && lightbox.classList.contains("is-open"));
            if (!userPaused && !hoverPaused && !focusPaused && !lightboxOpen && !document.hidden) {
              offset += SPEED * dt;
            }
          }
          offset = wrapOffset(offset, loopWidth);
          applyTransform();
        }
      }
      window.requestAnimationFrame(step);
    }

    window.requestAnimationFrame(step);

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        userPaused = !userPaused;
        syncToggleUI();
      });
    }

    function nudge(delta) {
      targetBoost += delta;
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", () => nudge(-300));
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => nudge(300));
    }

    viewport.addEventListener("mouseenter", () => {
      hoverPaused = true;
    });
    viewport.addEventListener("mouseleave", () => {
      hoverPaused = false;
    });
    viewport.addEventListener("focusin", (event) => {
      if (event.target && typeof event.target.matches === "function" && event.target.matches(":focus-visible")) {
        focusPaused = true;
      }
    });
    viewport.addEventListener("focusout", (event) => {
      if (!viewport.contains(event.relatedTarget)) {
        focusPaused = false;
      }
    });

    viewport.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        nudge(-300);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        nudge(300);
      } else if (event.key === " " && event.target === viewport) {
        event.preventDefault();
        userPaused = !userPaused;
        syncToggleUI();
      }
    });

    let activePointerId = null;

    viewport.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      dragging = true;
      movedDuringDrag = false;
      activePointerId = event.pointerId;
      targetBoost = 0;
      dragStartX = event.clientX;
      dragStartOffset = offset;
    });

    viewport.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - dragStartX;
      if (!movedDuringDrag && Math.abs(dx) > 6) {
        movedDuringDrag = true;
        viewport.classList.add("is-dragging");
        if (viewport.setPointerCapture && activePointerId !== null) {
          try {
            viewport.setPointerCapture(activePointerId);
          } catch (_) {}
        }
      }
      if (!movedDuringDrag) return;
      const loopWidth = getLoopWidth();
      if (loopWidth > 0) {
        offset = wrapOffset(dragStartOffset - dx, loopWidth);
        applyTransform();
      }
    });

    function endDrag(event) {
      if (!dragging) return;
      dragging = false;
      viewport.classList.remove("is-dragging");
      if (movedDuringDrag && event && viewport.releasePointerCapture && activePointerId !== null) {
        try {
          viewport.releasePointerCapture(activePointerId);
        } catch (_) {}
      }
      activePointerId = null;
      if (movedDuringDrag) {
        window.setTimeout(() => {
          movedDuringDrag = false;
        }, 60);
      }
    }

    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);

    wall.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-pw-open]");
      if (!btn) return;
      if (movedDuringDrag) {
        event.preventDefault();
        return;
      }
      const idx = Number.parseInt(btn.dataset.pwIndex || "0", 10);
      if (!Number.isNaN(idx) && items[idx]) {
        openLightbox(items, idx, btn);
      }
    });
  });
})();
