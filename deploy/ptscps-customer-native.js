/* Native scroll-snap carousel: no dependencies, naturally swipeable on touch. */
(() => {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.ptscps-customer-native').forEach(root => {
    const track = root.querySelector('.ptscps-customer-native__track');
    const items = [...root.querySelectorAll('.ptscps-customer-native__item')];
    if (!track || items.length < 2) return;
    const step = () => {
      if (items.length < 2) return 0;
      return Math.max(1,items[1].offsetLeft - items[0].offsetLeft);
    };
    const scroll = dir => {
      const d = step();
      if (!d) return;
      const end = track.scrollWidth - track.clientWidth;
      const target = dir > 0
        ? (track.scrollLeft >= end - d * .35 ? 0 : Math.min(end, track.scrollLeft + d))
        : (track.scrollLeft <= d * .35 ? end : Math.max(0, track.scrollLeft - d));
      track.scrollTo({left:target,behavior:reduce.matches?'instant':'smooth'});
    };
    root.querySelector('.ptscps-customer-native__prev')?.addEventListener('click', () => scroll(-1));
    root.querySelector('.ptscps-customer-native__next')?.addEventListener('click', () => scroll(1));
    let visible = false, timer = null;
    const stop = () => {if (timer) clearInterval(timer);timer=null;};
    const schedule = () => {
      stop();
      if (visible && !document.hidden && !reduce.matches && !root.matches(':hover') && !root.contains(document.activeElement))
        timer = setInterval(() => scroll(1), Number(root.dataset.interval) || 5000);
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting ?? false;
      schedule();
    }, {threshold:0.1});
    observer.observe(root);
    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', schedule);
    root.addEventListener('focusin', stop);
    root.addEventListener('focusout', () => queueMicrotask(schedule));
    document.addEventListener('visibilitychange', schedule);
    reduce.addEventListener?.('change', schedule);
  });
})();
