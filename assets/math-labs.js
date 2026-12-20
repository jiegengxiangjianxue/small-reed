(() => {
  'use strict';
  const removeFallback = () => {
    document.querySelectorAll('.math-lab').forEach((lab) => {
      if (lab.querySelector('.plot27 svg')) {
        lab.querySelector('.math-lab-fallback')?.remove();
        lab.dataset.enhanced = 'true';
      }
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', removeFallback, {once: true});
  } else {
    removeFallback();
  }
})();
