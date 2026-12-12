const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(pointer: fine)');

const revealSelector = [
  '.page-header',
  '.hero',
  '.stat',
  '.card',
  '.table tbody tr',
  '.summary-list li',
  '.empty',
].join(',');

const rippleSelector = '.btn, .icon-btn, .slot, .nav-link';

function prefersReducedMotion() {
  return reducedMotion.matches;
}

const revealObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    }
  }
}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

export function splitText(element) {
  if (element.dataset.split === 'done') {
    return;
  }
  const text = element.textContent.trim();
  element.dataset.split = 'done';
  if (prefersReducedMotion() || !text) {
    return;
  }
  element.setAttribute('aria-label', text);
  element.classList.add('split');
  element.textContent = '';
  let index = 0;
  text.split(/\s+/).forEach((word, wordIndex) => {
    if (wordIndex > 0) {
      element.appendChild(document.createTextNode(' '));
    }
    const wordSpan = document.createElement('span');
    wordSpan.className = 'word';
    wordSpan.setAttribute('aria-hidden', 'true');
    for (const char of word) {
      const charSpan = document.createElement('span');
      charSpan.className = 'char';
      charSpan.textContent = char;
      charSpan.style.setProperty('--i', String(index));
      index += 1;
      wordSpan.appendChild(charSpan);
    }
    element.appendChild(wordSpan);
  });
}

function reveal(element) {
  if (element.hasAttribute('data-reveal')) {
    return;
  }
  element.setAttribute('data-reveal', '');
  if (prefersReducedMotion()) {
    element.classList.add('is-visible');
    return;
  }
  const siblings = element.parentElement ? [...element.parentElement.children] : [element];
  const index = Math.min(siblings.indexOf(element), 12);
  element.style.setProperty('--reveal-delay', `${index * 55}ms`);
  revealObserver.observe(element);
}

function bindTilt(element) {
  if (element.dataset.tiltBound || prefersReducedMotion() || !finePointer.matches) {
    return;
  }
  element.dataset.tiltBound = 'true';
  const strength = Number(element.dataset.tilt || 4);
  element.addEventListener('pointermove', (event) => {
    const rect = element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    element.style.setProperty('--rx', `${((0.5 - y) * strength).toFixed(2)}deg`);
    element.style.setProperty('--ry', `${((x - 0.5) * strength).toFixed(2)}deg`);
    element.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    element.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
  });
  element.addEventListener('pointerleave', () => {
    element.style.setProperty('--rx', '0deg');
    element.style.setProperty('--ry', '0deg');
  });
}

export function enhance(root) {
  root.querySelectorAll('[data-split], .page-header h1').forEach(splitText);
  root.querySelectorAll(revealSelector).forEach(reveal);
  root.querySelectorAll('.stat').forEach((stat) => {
    if (!stat.hasAttribute('data-tilt')) {
      stat.setAttribute('data-tilt', '6');
    }
  });
  root.querySelectorAll('[data-tilt]').forEach(bindTilt);
}

export function watch(root) {
  enhance(root);
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) {
      return;
    }
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      enhance(root);
    });
  }).observe(root, { childList: true, subtree: true });
}

export function countUp(element, value, format = (number) => String(Math.round(number)), duration = 1400) {
  if (prefersReducedMotion() || !Number.isFinite(value) || value === 0) {
    element.textContent = format(value);
    return;
  }
  const start = performance.now();
  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4);
    element.textContent = format(value * eased);
    if (progress < 1) {
      requestAnimationFrame(frame);
    } else {
      element.textContent = format(value);
    }
  }
  requestAnimationFrame(frame);
}

export function bindRipples() {
  document.addEventListener('pointerdown', (event) => {
    const target = event.target.closest(rippleSelector);
    if (!target || prefersReducedMotion() || target.disabled) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2.2;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
    target.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove());
  });
}

export function bindScroll(topbar, progress) {
  let ticking = false;
  function update() {
    ticking = false;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? window.scrollY / max : 0;
    progress.style.transform = `scaleX(${ratio.toFixed(4)})`;
    topbar.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  function schedule() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

export function moveIndicator(nav) {
  const indicator = nav.querySelector('.nav-indicator');
  const active = nav.querySelector('.nav-link.active');
  if (!indicator) {
    return;
  }
  if (!active) {
    indicator.style.opacity = '0';
    return;
  }
  indicator.style.opacity = '1';
  indicator.style.width = `${active.offsetWidth}px`;
  indicator.style.transform = `translateX(${active.offsetLeft}px)`;
}

export function animateEntrance(view) {
  if (prefersReducedMotion()) {
    return;
  }
  view.classList.remove('is-entering');
  void view.offsetWidth;
  view.classList.add('is-entering');
}
