/* PTSCPS Lightweight Slider: no dependencies and no browser work before first HTML paint. */
(() => {
  'use strict';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sliders = document.querySelectorAll('.ptscps-light-slider');
  for (const slider of sliders) {
    const slides = [...slider.querySelectorAll('.ptscps-light-slider__slide')];
    if (slides.length < 2) continue;
    const previous = slider.querySelector('.ptscps-light-slider__prev');
    const next = slider.querySelector('.ptscps-light-slider__next');
    const toggle = slider.querySelector('.ptscps-light-slider__toggle');
    const interval = Math.min(20000, Math.max(2500, Number(slider.dataset.interval) || 5500));
    let index = 0, timer = null, visible = false, paused = false, busy = false;

    const hydrate = (slide) => {
      const img = slide.querySelector('img[data-src]');
      const source = slide.querySelector('source[data-srcset]');
      if (source) { source.srcset = source.dataset.srcset; source.removeAttribute('data-srcset'); }
      if (img) {
        if (img.dataset.srcset) {
          img.srcset = img.dataset.srcset;
          img.removeAttribute('data-srcset');
        }
        img.src = img.dataset.src;
        img.removeAttribute('data-src');
      }
      return img || slide.querySelector('img');
    };
    const stop = () => { if (timer) window.clearTimeout(timer); timer = null; };
    const eligible = () => visible && !paused && !reducedMotion.matches &&
      !document.hidden && !slider.matches(':hover') &&
      !slider.contains(document.activeElement);
    const schedule = () => {
      stop();
      if (eligible()) timer = window.setTimeout(() => advance(1), interval);
    };
    async function advance(direction) {
      if (busy) return;
      const target = (index + direction + slides.length) % slides.length;
      if (target === index) return;
      busy = true;
      stop();
      const nextSlide = slides[target];
      const img = hydrate(nextSlide);
      if (img && !img.complete) {
        try { await img.decode(); } catch { /* keep navigation available on a failed image */ }
      }
      if (!slider.isConnected) return;
      slides[index].classList.remove('is-active');
      slides[index].setAttribute('aria-hidden', 'true');
      slides[index].setAttribute('inert', '');
      nextSlide.classList.add('is-active');
      nextSlide.removeAttribute('aria-hidden');
      nextSlide.removeAttribute('inert');
      index = target;
      busy = false;
      schedule();
    }
    previous?.addEventListener('click', () => advance(-1));
    next?.addEventListener('click', () => advance(1));
    toggle?.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      toggle.setAttribute('aria-label', paused ? 'Tiếp tục tự động chuyển ảnh' : 'Tạm dừng tự động chuyển ảnh');
      toggle.textContent = paused ? '▶' : 'Ⅱ';
      schedule();
    });
    slider.addEventListener('mouseenter', stop);
    slider.addEventListener('mouseleave', schedule);
    slider.addEventListener('focusin', stop);
    slider.addEventListener('focusout', schedule);
    document.addEventListener('visibilitychange', schedule);
    reducedMotion.addEventListener?.('change', schedule);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .45;
      schedule();
    }, {threshold:[0,.45,1]});
    observer.observe(slider);
    // Deliberately do not preload or decode slides 2+ until navigation.
  }
})();
