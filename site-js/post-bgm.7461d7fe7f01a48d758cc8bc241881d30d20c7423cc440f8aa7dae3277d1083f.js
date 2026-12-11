(() => {
  "use strict";

  const formatTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "--:--";
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  const boot = () => {
    const roots = Array.from(document.querySelectorAll("[data-post-bgm]"));
    if (!roots.length) return;

    roots.forEach((root) => {
      const audio = root.querySelector("[data-bgm-audio]");
      const card = root.querySelector("[data-bgm-card]");
      const toggleBtn = root.querySelector("[data-bgm-toggle]");
      const seek = root.querySelector("[data-bgm-seek]");
      const timeEl = root.querySelector("[data-bgm-time]");
      const loopBtn = root.querySelector("[data-bgm-loop]");
      const muteBtn = root.querySelector("[data-bgm-mute]");
      const floating = root.querySelector("[data-bgm-floating]");
      const floatingToggle = root.querySelector("[data-bgm-floating-toggle]");
      const floatingClose = root.querySelector("[data-bgm-floating-close]");

      if (!audio || !toggleBtn) return;

      const title = root.dataset.title || "";
      const artist = root.dataset.artist || "";
      const label = artist ? `${title} · ${artist}` : title;
      const shouldAutoplay = root.dataset.autoplay === "true";

      let isSeeking = false;
      let hasStarted = false;
      let cardVisible = true;
      let floatingDismissed = false;

      const syncFloating = () => {
        if (!floating) return;
        const show = hasStarted && !cardVisible && !floatingDismissed && !audio.paused;
        floating.hidden = !show;
        floating.setAttribute("aria-hidden", String(!show));
      };

      const syncPlaybackUI = () => {
        const playing = !audio.paused && !audio.ended;
        root.classList.toggle("is-playing", playing);
        if (playing) hasStarted = true;
        toggleBtn.setAttribute("aria-pressed", String(playing));
        toggleBtn.setAttribute(
          "aria-label",
          playing ? `暂停背景音乐：${label}` : `播放背景音乐：${label}`
        );
        if (floatingToggle) {
          floatingToggle.setAttribute("aria-pressed", String(playing));
          floatingToggle.setAttribute(
            "aria-label",
            playing ? `暂停背景音乐：${label}` : `播放背景音乐：${label}`
          );
        }
        syncFloating();
      };

      const syncProgress = () => {
        const dur = audio.duration;
        const cur = audio.currentTime || 0;
        if (timeEl) {
          timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
        }
        if (seek) {
          const valid = Number.isFinite(dur) && dur > 0;
          seek.disabled = !valid;
          if (!isSeeking) {
            const ratio = valid ? Math.max(0, Math.min(1, cur / dur)) : 0;
            seek.value = String(Math.round(ratio * 1000));
            seek.style.setProperty("--bgm-progress", `${(ratio * 100).toFixed(2)}%`);
          }
        }
      };

      const syncMuteUI = () => {
        const muted = audio.muted || audio.volume === 0;
        root.classList.toggle("is-muted", muted);
        if (muteBtn) {
          muteBtn.setAttribute("aria-pressed", String(muted));
          muteBtn.setAttribute("aria-label", muted ? "取消静音" : "静音");
        }
      };

      const syncLoopUI = () => {
        if (loopBtn) {
          loopBtn.classList.toggle("is-active", audio.loop);
          loopBtn.setAttribute("aria-pressed", String(audio.loop));
        }
      };

      const togglePlay = () => {
        if (audio.paused) {
          floatingDismissed = false;
          const p = audio.play();
          if (p && typeof p.catch === "function") {
            p.catch(() => {
              syncPlaybackUI();
            });
          }
        } else {
          audio.pause();
        }
      };

      toggleBtn.addEventListener("click", togglePlay);
      if (floatingToggle) floatingToggle.addEventListener("click", togglePlay);
      if (floatingClose) {
        floatingClose.addEventListener("click", () => {
          floatingDismissed = true;
          syncFloating();
        });
      }

      if (loopBtn) {
        loopBtn.addEventListener("click", () => {
          audio.loop = !audio.loop;
          syncLoopUI();
        });
      }

      if (muteBtn) {
        muteBtn.addEventListener("click", () => {
          audio.muted = !audio.muted;
          syncMuteUI();
        });
      }

      if (seek) {
        seek.addEventListener("pointerdown", () => {
          isSeeking = true;
        });
        seek.addEventListener("input", () => {
          isSeeking = true;
          const ratio = Number(seek.value) / 1000;
          seek.style.setProperty("--bgm-progress", `${(ratio * 100).toFixed(2)}%`);
          if (Number.isFinite(audio.duration) && audio.duration > 0 && timeEl) {
            timeEl.textContent = `${formatTime(ratio * audio.duration)} / ${formatTime(audio.duration)}`;
          }
        });
        const commitSeek = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
          }
          isSeeking = false;
          syncProgress();
        };
        seek.addEventListener("change", commitSeek);
        seek.addEventListener("pointerup", commitSeek);
        seek.addEventListener("pointercancel", () => {
          isSeeking = false;
          syncProgress();
        });
      }

      audio.addEventListener("play", syncPlaybackUI);
      audio.addEventListener("pause", syncPlaybackUI);
      audio.addEventListener("ended", syncPlaybackUI);
      audio.addEventListener("loadedmetadata", syncProgress);
      audio.addEventListener("durationchange", syncProgress);
      audio.addEventListener("timeupdate", syncProgress);
      audio.addEventListener("volumechange", syncMuteUI);

      if ("mediaSession" in navigator && typeof window.MediaMetadata === "function") {
        audio.addEventListener(
          "play",
          () => {
            try {
              navigator.mediaSession.metadata = new window.MediaMetadata({
                title: title || "BGM",
                artist: artist || "",
                album: document.title || "",
              });
            } catch (_) {}
          },
          { once: true }
        );
      }

      if (card && "IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              cardVisible = entry.isIntersecting;
              syncFloating();
            });
          },
          { threshold: 0.05 }
        );
        observer.observe(card);
      }

      syncLoopUI();
      syncMuteUI();
      syncProgress();
      syncPlaybackUI();

      if (shouldAutoplay) {
        const attempt = audio.play();
        if (attempt && typeof attempt.catch === "function") {
          attempt.catch(() => {
            // Browser blocked unmuted autoplay until user interaction; keep ready state quietly.
            syncPlaybackUI();
          });
        }
      }
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
