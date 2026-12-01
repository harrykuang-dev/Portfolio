// Keep native details semantics and keyboard activation; defer closing until
// the content has folded away. A second click reverses from the current frame.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Modules run on GitHub Pages. Keep the mobile menu usable when the
// portfolio is opened directly from a local HTML file.
if (window.location.protocol === 'file:') {
  const navigation = document.querySelector('.nav');
  const menu = navigation.querySelector('.nav__toggle');
  const setMenuOpen = open => {
    navigation.classList.toggle('is-open', open);
    document.body.classList.toggle('nav-locked', open);
    menu.setAttribute('aria-expanded', String(open));
  };
  menu.addEventListener('click', () => setMenuOpen(menu.getAttribute('aria-expanded') === 'false'));
  navigation.addEventListener('click', event => {
    if (event.target.closest('a[href]')) setMenuOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenuOpen(false);
      menu.focus();
    }
  });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', event => {
    if (event.matches) setMenuOpen(false);
  });
}

document.querySelectorAll('details').forEach(details => {
  const summary = details.querySelector(':scope > summary');
  if (!summary) return;
  const content = document.createElement('div');
  content.className = 'disclosure-content';
  while (summary.nextSibling) content.append(summary.nextSibling);
  details.append(content);
  let animation;
  let expanded = details.open;
  details.dataset.expanded = String(expanded);

  const finish = () => {
    if (animation) animation.cancel();
    animation = null;
    details.open = expanded;
    content.style.removeProperty('height');
    content.style.removeProperty('overflow');
    content.inert = !expanded;
  };
  summary.addEventListener('click', event => {
    if (event.target.closest('a')) return;
    event.preventDefault();
    const height = details.open ? content.getBoundingClientRect().height : 0;
    const opacity = details.open ? getComputedStyle(content).opacity : 0;
    expanded = !expanded;
    details.dataset.expanded = String(expanded);
    if (animation) animation.cancel();
    animation = null;
    if (reducedMotion.matches) { finish(); return; }
    details.open = true;
    content.inert = !expanded;
    // Mount fixed-height embeds before measuring the opening destination.
    if (expanded) {
      if (details.matches('[data-media-url]')) syncPreview(details);
      if (details.matches('#videos, #social')) {
        details.querySelectorAll('[data-media-url]').forEach(preview => {
          preview.open = true;
          syncPreview(preview);
        });
      }
    }
    content.style.overflow = 'hidden';
    animation = content.animate([
      { height: `${height}px`, opacity },
      { height: expanded ? `${content.scrollHeight}px` : '0px', opacity: expanded ? 1 : 0 }
    ], { duration: expanded ? 460 : 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    animation.onfinish = finish;
  });
  // Native/programmatic toggles (including opening embedded previews).
  details.addEventListener('toggle', () => {
    if (animation) return;
    expanded = details.open;
    details.dataset.expanded = String(expanded);
    content.inert = !expanded;
  });
  reducedMotion.addEventListener('change', finish);
});

document.querySelectorAll('[data-language-link]').forEach(link => {
  link.addEventListener('click', () => {
    const target = new URL(link.href);
    target.hash = window.location.hash;
    link.href = target.href;
  });
});

// Keep links to evidence and to the published Holodori-Auto anchor useful
// even when the target starts inside a collapsed project.
function revealHashTarget() {
  const fragment = window.location.hash.slice(1);
  if (!fragment) return;
  let id;
  try { id = decodeURIComponent(fragment); } catch { return; }
  const target = document.getElementById(id);
  if (!target) return;
  let changed = false;
  for (let panel = target.closest('details'); panel; panel = panel.parentElement.closest('details')) {
    if (!panel.open) {
      panel.open = true;
      changed = true;
    }
  }
  if (changed) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
}
window.addEventListener('hashchange', revealHashTarget);
const workPreview = document.querySelector('.work-preview');
workPreview.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    if (link.hash === window.location.hash) revealHashTarget();
  });
});
const previewPointer = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
let previewPaint = 0;
let previewPointerPosition;
workPreview.addEventListener('pointermove', event => {
  if (!previewPointer.matches || event.pointerType === 'touch') return;
  previewPointerPosition = event;
  if (previewPaint) return;
  previewPaint = requestAnimationFrame(() => {
    const { left, top } = workPreview.getBoundingClientRect();
    workPreview.style.setProperty('--preview-x', `${previewPointerPosition.clientX - left}px`);
    workPreview.style.setProperty('--preview-y', `${previewPointerPosition.clientY - top}px`);
    previewPaint = 0;
  });
}, { passive: true });
revealHashTarget();

const topNav = document.querySelector('.nav');
const heroHeading = document.getElementById('hero-h');
const sectionLinks = [...topNav.querySelectorAll('.nav__links a[href^="#"]')];
const linkedSections = sectionLinks.map(link => document.getElementById(link.hash.slice(1)));
let navUpdate = 0;
function updateNavigation() {
  navUpdate = 0;
  const navBottom = topNav.getBoundingClientRect().bottom;
  const pastName = heroHeading.getBoundingClientRect().bottom <= navBottom;
  const threshold = navBottom + 32;
  const current = linkedSections.findLastIndex(section => section.getBoundingClientRect().top <= threshold);
  topNav.toggleAttribute('data-compact-brand', pastName);
  sectionLinks.forEach((link, index) => {
    if (index === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
function scheduleNavigationUpdate() {
  if (!navUpdate) navUpdate = requestAnimationFrame(updateNavigation);
}
window.addEventListener('scroll', scheduleNavigationUpdate, { passive: true });
window.addEventListener('resize', scheduleNavigationUpdate);
window.addEventListener('pageshow', scheduleNavigationUpdate);
document.fonts?.ready.then(scheduleNavigationUpdate);
updateNavigation();

const imageViewer = document.getElementById('image-viewer');
const viewerFrame = imageViewer.querySelector('.image-viewer__frame');
const viewerImage = viewerFrame.querySelector('img');
const viewerScrim = imageViewer.querySelector('.image-viewer__scrim');
const viewerClose = imageViewer.querySelector('.image-viewer__close');
const viewerPage = document.documentElement;
let viewing;
let pressOutsideImage;

// Map the full image back to the pixels the thumbnail actually displays.
function thumbnailTransform(thumbnail) {
  const source = thumbnail.getBoundingClientRect();
  const image = viewerImage.getBoundingClientRect();
  const frame = viewerFrame.getBoundingClientRect();
  if (!source.width || !source.height) return 'none';
  const width = Math.min(source.width, source.height * image.width / image.height);
  const height = width * image.height / image.width;
  const scale = width / image.width;
  const x = source.left + (source.width - width) / 2 - frame.left - (image.left - frame.left) * scale;
  const y = source.top + (source.height - height) / 2 - frame.top - (image.top - frame.top) * scale;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

function animateViewer(from, to, fromOpacity, toOpacity, duration) {
  const timing = { duration, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' };
  return [
    viewerFrame.animate([{ transform: from }, { transform: to }], timing),
    ...[viewerScrim, viewerClose].map(element => element.animate([{ opacity: fromOpacity }, { opacity: toOpacity }], timing))
  ];
}

function closeImageViewer() {
  const session = viewing;
  if (!session || session.closing) return;
  session.closing = true;
  const finish = () => {
    session.trigger.classList.remove('is-viewing');
    imageViewer.close();
    viewerPage.style.removeProperty('--viewer-scrollbar-width');
    session.animations.forEach(animation => animation.cancel());
    viewerImage.removeAttribute('src');
    viewing = undefined;
    session.trigger.focus({ preventScroll: true });
  };
  if (reducedMotion.matches) { finish(); return; }
  const from = getComputedStyle(viewerFrame).transform;
  const opacity = Number(getComputedStyle(viewerScrim).opacity);
  session.animations.forEach(animation => animation.cancel());
  session.animations = animateViewer(from, thumbnailTransform(session.thumbnail), opacity, 0, 260);
  session.animations[0].onfinish = finish;
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('a[data-enlarge]');
  if (!trigger || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (typeof imageViewer.showModal !== 'function') return;
  event.preventDefault();
  if (viewing) return;

  const thumbnail = trigger.querySelector('img');
  const session = { trigger, thumbnail, animations: [], closing: false };
  viewing = session;
  pressOutsideImage = false;
  viewerImage.alt = thumbnail.alt;
  viewerImage.src = thumbnail.currentSrc || thumbnail.src;
  // The declared dimensions describe the original, including when the preview is letterboxed.
  const width = Number(thumbnail.getAttribute('width'));
  const height = Number(thumbnail.getAttribute('height'));
  viewerFrame.style.setProperty('--image-ratio', width / height);
  viewerFrame.style.setProperty('--image-width', `${width}px`);
  viewerPage.style.setProperty('--viewer-scrollbar-width', `${window.innerWidth - viewerPage.clientWidth}px`);
  imageViewer.showModal();
  trigger.classList.add('is-viewing');
  if (!reducedMotion.matches) session.animations = animateViewer(thumbnailTransform(thumbnail), 'none', 0, 1, 340);

  // Keep the cached preview visible while the original decodes on demand.
  const original = new Image();
  original.src = trigger.href;
  Promise.all([original.decode(), session.animations[0]?.finished]).then(() => {
    if (viewing === session && !session.closing) viewerImage.src = original.src;
  }).catch(() => {});
});

viewerClose.addEventListener('click', closeImageViewer);
imageViewer.addEventListener('cancel', event => {
  event.preventDefault();
  closeImageViewer();
});
imageViewer.addEventListener('pointerdown', event => { pressOutsideImage = event.target === imageViewer; });
imageViewer.addEventListener('click', event => {
  if (pressOutsideImage && event.target === imageViewer) closeImageViewer();
  pressOutsideImage = false;
});
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) viewing?.animations.forEach(animation => animation.finish());
});

function syncPreview(details) {
  const slot = details.querySelector('.embed-slot');
  let parent = details.parentElement;
  let visible = details.open;
  while (parent) {
    if (parent.tagName === 'DETAILS' && !parent.open) visible = false;
    parent = parent.parentElement;
  }
  if (!visible) { slot.replaceChildren(); return; }
  if (slot.childElementCount) return;
  const url = new URL(details.dataset.mediaUrl);
  let src;
  if (url.origin === 'https://www.instagram.com' && /^\/(p|reel)\/[A-Za-z0-9_-]+\/$/.test(url.pathname)) {
    src = url.href + 'embed/';
  } else if (url.origin === 'https://www.facebook.com') {
    const plugin = url.pathname.startsWith('/share/r/') ? 'video.php' : 'post.php';
    src = 'https://www.facebook.com/plugins/' + plugin + '?href=' + encodeURIComponent(url.href) + '&show_text=true&width=500';
  } else return;
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = details.dataset.previewTitle;
  iframe.allow = 'encrypted-media; picture-in-picture; fullscreen';
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  slot.append(iframe);
}
document.querySelectorAll('[data-media-url]').forEach(details => {
  details.addEventListener('toggle', () => syncPreview(details));
  syncPreview(details);
});
document.querySelectorAll('#videos, #social').forEach(section => {
  section.addEventListener('toggle', () => {
    section.querySelectorAll('[data-media-url]').forEach(details => {
      if (section.open) details.open = true;
      syncPreview(details);
    });
  });
});

const creatorVideos = document.getElementById('creator-videos');
if (creatorVideos) {
  creatorVideos.addEventListener('toggle', () => {
    creatorVideos.querySelectorAll('iframe[data-src]').forEach(frame => {
      if (creatorVideos.open) {
        if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
      } else {
        frame.removeAttribute('src');
      }
    });
  });
}

// Warm compressed previews one at a time, after the initial page has settled.
// Use the real image elements so responsive selection and decoded images are
// reused when a disclosure opens; originals are never requested here.
(() => {
  const connection = navigator.connection;
  const constrained = () => connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '');
  const images = [...document.querySelectorAll('img[loading="lazy"]')];
  let lastInteraction = performance.now();
  for (const event of ['pointerdown', 'touchstart', 'keydown', 'scroll']) {
    window.addEventListener(event, () => { lastInteraction = performance.now(); }, { passive: true });
  }
  const idle = callback => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(callback);
    else window.setTimeout(callback, 200);
  };
  let index = 0;
  let started = false;
  const next = () => {
    if (index >= images.length) return;
    window.setTimeout(() => idle(() => {
      if (document.hidden || constrained() || performance.now() - lastInteraction < 1200) {
        next();
        return;
      }
      const image = images[index++];
      if (image.complete && image.naturalWidth) { next(); return; }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        image.removeEventListener('load', finish);
        image.removeEventListener('error', finish);
        next();
      };
      image.addEventListener('load', finish, { once: true });
      image.addEventListener('error', finish, { once: true });
      image.fetchPriority = 'low';
      image.decoding = 'async';
      image.loading = 'eager';
      if (image.complete) finish();
    }), 350);
  };
  const start = () => {
    if (started) return;
    started = true;
    next();
    // Establish connections without running hidden third-party players, which
    // can consume CPU and bandwidth even when the browser is otherwise idle.
    idle(() => {
      if (constrained() || document.hidden) return;
      for (const href of ['https://www.instagram.com', 'https://www.facebook.com', 'https://player.bilibili.com']) {
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = href;
        document.head.append(link);
      }
    });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
