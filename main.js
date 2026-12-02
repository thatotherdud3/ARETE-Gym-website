(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Carry one editorial veil across documents; warm only the chosen route.
  const loader = $('.page-loader');
  const destination = $('.loader-destination');
  const transitionKey = 'arete:transition:v1';
  const routes = {
    'index.html': {name:'', hero:'img/hero.webp'},
    'classes.html': {name:'Classes', hero:'img/classes-hero.webp'},
    'memberships.html': {name:'Memberships', hero:'img/membership-hero.webp'},
    'contact.html': {name:'Contact & About', hero:'img/about-hero.webp'},
    '404.html': {name:'Page not found', hero:'img/classes-hero.webp'}
  };
  const routeKey = url => url.pathname.split('/').pop() || 'index.html';
  const routeFor = url => Object.prototype.hasOwnProperty.call(routes, routeKey(url)) ? routes[routeKey(url)] : null;
  const sameDirectory = url => new URL('./',url).pathname === new URL('./',location.href).pathname;
  function showDestination(name) {
    if (!loader || !destination) return;
    destination.textContent = name || '';
    loader.classList.toggle('has-destination', Boolean(name));
  }
  let navigating = false, navigationTimer, recoveryTimer, splashTimer, safetyTimer, warmHero, warmDocument;
  function warmRoute(url, route) {
    if (navigator.connection?.saveData) return;
    const target = new URL(url.href);
    target.hash = '';
    // Native prefetch is a best-effort navigation cache hint; Safari/older browsers
    // can warm their ordinary HTTP cache instead. Neither blocks navigation.
    try {
      const hint = document.createElement('link');
      if (hint.relList?.supports('prefetch')) {
        hint.rel = 'prefetch';
        hint.href = target.href;
        document.head.append(hint);
        warmDocument = hint;
      } else {
        fetch(target.href, {credentials:'same-origin', cache:'default'})
          .then(response => response.arrayBuffer()).catch(() => {});
      }
    } catch {}
    try {
      warmHero = new Image();
      warmHero.src = new URL(route.hero, target).href;
    } catch {}
  }
  const hide = () => {
    clearTimeout(splashTimer);
    clearTimeout(safetyTimer);
    loader?.classList.remove('leaving');
    loader?.classList.add('done');
  };
  const resetNavigation = () => {
    clearTimeout(navigationTimer);
    clearTimeout(recoveryTimer);
    warmDocument?.remove();
    warmDocument = warmHero = null;
    navigating = false;
    try { sessionStorage.removeItem(transitionKey); } catch {}
    hide();
    document.body.classList.remove('menu-open');
  };
  if (loader) {
    // The synchronous HTML bootstrap restores the already-lit veil before paint.
    const internalArrival = loader.classList.contains('arriving');
    const homepage = routeKey(new URL(location.href)) === 'index.html';
    const minimum = internalArrival ? 180 : (homepage ? 1650 : 400);
    const started = performance.now();
    const finish = () => {
      if (navigating || loader.classList.contains('done')) return;
      clearTimeout(splashTimer);
      splashTimer = setTimeout(() => {
        if (navigating || loader.classList.contains('done')) return;
        // Let the browser paint the carried-over veil before fading it out.
        if (internalArrival) {
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!navigating && !loader.classList.contains('done')) hide();
          }));
        } else hide();
      }, Math.max(0, minimum - (performance.now() - started)));
    };
    if (reduce) hide();
    else {
      safetyTimer = setTimeout(hide, 2400);
      if (internalArrival) {
        // Shared CSS and the selected hero are warm when the browser allows it.
        // Reveal as soon as the incoming hero is available, even if lazy assets
        // or fonts are still loading. A failed image must never trap the veil.
        const hero = $('.hero img');
        if (!hero || hero.complete) finish();
        else {
          hero.addEventListener('load', finish, {once:true});
          hero.addEventListener('error', finish, {once:true});
        }
      } else if (document.readyState === 'complete') finish();
      else addEventListener('load', finish, {once:true});
    }
    addEventListener('pageshow', e => { if (e.persisted) resetNavigation(); });
    addEventListener('pagehide', () => {
      clearTimeout(navigationTimer);
      clearTimeout(recoveryTimer);
    });
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey ||
          e.shiftKey || e.altKey || a.hasAttribute('download') ||
          (a.target && a.target !== '_self')) return;
      const u = new URL(a.href, location.href);
      const route = routeFor(u);
      if (u.origin !== location.origin || u.pathname === location.pathname ||
          !sameDirectory(u) || !route || reduce) return;
      e.preventDefault();
      if (navigating) return;
      navigating = true;
      clearTimeout(splashTimer);
      clearTimeout(safetyTimer);
      showDestination(route.name);
      loader.classList.remove('done', 'arriving');
      loader.classList.add('leaving');
      warmRoute(u, route);
      // Complete the 1150ms fade to black before the document handoff.
      // The incoming document continues the same lit veil, then fades over 1400ms.
      navigationTimer = setTimeout(() => {
        try {
          sessionStorage.setItem(transitionKey, JSON.stringify({href:u.href, at:Date.now()}));
        } catch {}
        try { location.assign(u.href); } catch { resetNavigation(); }
      }, 1450);
      recoveryTimer = setTimeout(resetNavigation, 5500);
    });
  }

  // Nav: hide on scroll down, reveal on scroll up
  const nav = $('.global-nav');
  if (nav) {
    let lastY = scrollY, ticking = false;
    const onScroll = () => {
      const y = Math.max(scrollY, 0);
      if (y > lastY && y > 140) nav.classList.add('nav-hidden');
      else if (y < lastY) nav.classList.remove('nav-hidden');
      lastY = y;
      ticking = false;
    };
    addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
    }, { passive: true });
  }

  // Animate the individual lines once, when their own hero enters view.
  const heroes = $$('.hero-text');
  if (!reduce) {
    const first = heroes[0];
    if (first) {
      first.classList.add('hero-lines-pending');
      let revealed = false;
      const show = () => {
        if (revealed) return;
        revealed = true;
        requestAnimationFrame(() => requestAnimationFrame(() => first.classList.add('hero-lines-in')));
      };
      if (!loader || loader.classList.contains('done')) show();
      else {
        const observer = new MutationObserver(() => {
          if (loader.classList.contains('done')) { setTimeout(show, 450); observer.disconnect(); }
        });
        observer.observe(loader, {attributes:true, attributeFilter:['class']});
        setTimeout(() => { show(); observer.disconnect(); }, 3000);
      }
    }
    if ('IntersectionObserver' in window) {
      const heroObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('hero-lines-in');
          heroObserver.unobserve(entry.target);
        });
      }, {threshold:0, rootMargin:'0px 0px -5% 0px'});
      heroes.slice(1).forEach(hero => {
        hero.classList.add('hero-lines-pending');
        heroObserver.observe(hero);
      });
    }
  }

  // Editorial reveals: do not hide above-fold or nested content.
  if (!reduce && 'IntersectionObserver' in window) {
    const reveal = el => { el.classList.add('in'); io.unobserve(el); };
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) reveal(entry.target); });
    }, {threshold:0, rootMargin:'0px 0px -4% 0px'});
    const candidates = $$('section > *:not(.grid-3), .class-card, .cotm, .schedule-block, .quote-card, .newsletter, .product-card');
    const cards = new Set(candidates.filter(el => el.matches('.product-card, .class-card')));
    candidates.forEach(el => {
      if (el.closest('.hero, .global-nav') || el.getBoundingClientRect().top < innerHeight * .85) return;
      if (!cards.has(el) && candidates.some(other => other !== el && cards.has(other) && el.contains(other))) return;
      if (candidates.some(other => other !== el && other.contains(el) && other.classList.contains('reveal'))) return;
      el.classList.add('reveal');
      if (el.querySelector('.photo')) el.classList.add('reveal-photo-parent');
      if (cards.has(el)) {
        const siblings = [...el.parentElement.children].filter(child => child.matches('.product-card, .class-card'));
        el.style.setProperty('--reveal-delay', (siblings.indexOf(el) % 3) * 65 + 'ms');
      }
      io.observe(el);
    });
    document.addEventListener('focusin', e => {
      for (let node = e.target; node && node !== document; node = node.parentElement) {
        if (node.classList?.contains('reveal')) reveal(node);
      }
    });
  }

  // Images are visible by default. Animate only decoded/loaded photographs in view;
  // never leave a pending clip-path on a lazy, failed or unobserved image.
  if (!reduce && 'IntersectionObserver' in window && window.CSS?.supports('clip-path','inset(0 0 60% 0)')) {
    const photos = $$('.hero > .photo, .col-img > .photo, .tier-img > .photo, .product-media > .photo');
    const firstPhoto = $('.hero > .photo');
    const seen = new WeakSet();
    const visible = img => {
      const r = img.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    };
    const play = img => {
      if (seen.has(img) || !img.complete || !img.naturalWidth || !visible(img)) return;
      if (img === firstPhoto && loader && !loader.classList.contains('done')) return;
      seen.add(img);
      photoObserver.unobserve(img);
      img.classList.add(img === firstPhoto ? 'hero-photo-in' : 'photo-mask-in');
    };
    const photoObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) play(entry.target); });
    }, {threshold:0,rootMargin:'0px'});
    photos.forEach(img => {
      img.addEventListener('load', () => play(img), {once:true});
      img.addEventListener('error', () => {
        photoObserver.unobserve(img);
        img.classList.remove('photo-mask-in');
      }, {once:true});
      if (img === firstPhoto && loader && !loader.classList.contains('done')) {
        const watch = new MutationObserver(() => {
          if (loader.classList.contains('done')) {
            watch.disconnect();
            play(img);
          }
        });
        watch.observe(loader,{attributes:true,attributeFilter:['class']});
        setTimeout(() => { watch.disconnect(); play(img); }, 3000);
      } else if (visible(img) && img.complete) {
        // Already visible when JavaScript starts: don't flash or conceal it.
        seen.add(img);
      } else photoObserver.observe(img);
    });
    // Keyboard access always exposes the actual product, without an active mask.
    document.addEventListener('focusin', e => {
      const img = e.target.closest('.product-media')?.querySelector('.photo');
      if (!img) return;
      seen.add(img);
      photoObserver.unobserve(img);
      img.classList.remove('photo-mask-in');
    });
  }

  // Gentle parallax only on larger, fine-pointer devices; one update per frame.
  const imgs = $$('.hero .photo:not(.contain)');
  const desktopMotion = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  if (!reduce && imgs.length) {
    let queued = false;
    const tick = () => {
      queued = false;
      imgs.forEach(img => {
        if (!desktopMotion.matches) { img.style.removeProperty('transform'); return; }
        const r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight));
        img.style.transform = 'translate3d(0,' + (p * Math.min(r.height * .025, 24)).toFixed(2) + 'px,0) scale(1.065)';
      });
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
    addEventListener('scroll', schedule, {passive:true});
    addEventListener('resize', schedule, {passive:true});
    desktopMotion.addEventListener?.('change', schedule);
    schedule();
  }

  // Mobile menu
  const left = $('.nav-left'), links = $$('.pill-nav a');
  if (left && links.length) {
    const b = document.createElement('button');
    b.className = 'menu-btn'; b.setAttribute('aria-label', 'Menu'); b.innerHTML = '<span></span><span></span>';
    left.appendChild(b);
    const m = document.createElement('div'); m.className = 'mobile-menu';
    const hasHome = links.some(a => a.getAttribute('href') === 'index.html');
    m.innerHTML = (hasHome ? '' : '<a href="index.html">HOME</a>') + links.map(a => `<a href="${a.getAttribute('href')}">${a.textContent}</a>`).join('');
    document.body.appendChild(m);
    b.addEventListener('click', () => document.body.classList.toggle('menu-open'));
  }

  // Product quick view
  if ($('.plus-btn')) {
    const qv = document.createElement('div'); qv.className = 'qv';
    qv.innerHTML = `<div class="qv-box" role="dialog" aria-modal="true"><button class="qv-close" aria-label="Close">&times;</button><div class="qv-img"><img alt=""></div><div class="qv-info"><span class="qv-badge">Members only</span><h3></h3><div class="qv-price"></div><p>Balenciaga Active, crafted from performance fabrics. Available exclusively to ARETE members.</p><div class="qv-sizes">${['XS','S','M','L','XL'].map(s => `<button type="button"${s === 'M' ? ' class="on"' : ''}>${s}</button>`).join('')}</div><button class="qv-add" type="button">Add to bag</button><div class="qv-nav" role="group" aria-label="Browse collection"><button class="qv-prev" type="button" aria-label="Previous product"><span aria-hidden="true">←</span> Previous</button><span class="qv-index" role="status" aria-live="polite" aria-atomic="true"></span><button class="qv-next" type="button" aria-label="Next product">Next <span aria-hidden="true">→</span></button></div></div></div>`;
    document.body.append(qv);
    const modalImage = $('.qv-img img', qv);
    const dialog = $('.qv-box', qv);
    dialog.setAttribute('aria-labelledby', 'qv-title');
    $('h3', qv).id = 'qv-title';
    qv.inert = true;
    const productButtons = $$('.plus-btn');
    const products = productButtons.map(btn => btn.closest('.product-card'));
    const wrapIndex = (index, delta, count) => (index + delta + count) % count;
    let currentCard = null, returnFocus = null, flight = null, currentIndex = 0;
    let switchAnimations = [];
    const cancelSwitch = () => {
      switchAnimations.forEach(animation => animation.cancel());
      switchAnimations = [];
    };
    const cancelFlight = () => {
      if (flight) { flight.cancel(); flight = null; }
      modalImage.classList.remove('image-in-flight');
      document.querySelector('.qv-flight')?.remove();
    };
    const close = (restore = true) => {
      if (!qv.classList.contains('open')) return;
      cancelFlight();
      cancelSwitch();
      qv.classList.remove('open');
      qv.inert = true;
      document.body.classList.remove('scroll-lock');
      if (restore) returnFocus?.focus({preventScroll:true});
    };
    function animateProduct(source, start) {
      if (reduce || !source.animate || !source.complete || !source.naturalWidth) return;
      const end = modalImage.getBoundingClientRect();
      if (start.width < 1 || start.height < 1 || end.width < 1 || end.height < 1) return;
      const clone = source.cloneNode(false);
      clone.className = 'qv-flight';
      clone.alt = '';
      clone.loading = 'eager';
      clone.setAttribute('aria-hidden', 'true');
      Object.assign(clone.style, {left:end.left+'px', top:end.top+'px', width:end.width+'px', height:end.height+'px'});
      document.body.append(clone);
      modalImage.classList.add('image-in-flight');
      flight = clone.animate([
        {transform:'translate('+(start.left-end.left)+'px,'+(start.top-end.top)+'px) scale('+start.width/end.width+','+start.height/end.height+')', opacity:1},
        {transform:'none', opacity:1, offset:.86},
        {transform:'none', opacity:0}
      ], {duration:480, easing:'cubic-bezier(.22,.75,.22,1)'});
      const active = flight;
      active.finished.then(() => { if (flight === active) cancelFlight(); }, () => {});
    }
    function showProduct(index) {
      currentIndex = index;
      currentCard = products[index];
      const source = $('img', currentCard);
      modalImage.src = source.currentSrc || source.src;
      modalImage.alt = source.alt;
      $('h3', qv).textContent = $('.product-name', currentCard).textContent;
      $('.qv-price', qv).replaceChildren(...Array.from($('.product-price', currentCard).childNodes, node => node.cloneNode(true)));
      $$('.qv-sizes button', qv).forEach(size => {
        const selected = size.textContent === 'M';
        size.classList.toggle('on', selected);
        size.setAttribute('aria-pressed', String(selected));
      });
      $('.qv-index',qv).textContent = String(index + 1).padStart(2,'0') + ' / ' + String(products.length).padStart(2,'0');
      return source;
    }
    function browse(delta) {
      if (!qv.classList.contains('open') || products.length < 2) return;
      cancelFlight();
      cancelSwitch();
      showProduct(wrapIndex(currentIndex, delta, products.length));
      if (!reduce && modalImage.animate) {
        switchAnimations = [
          modalImage.animate([{opacity:.25,transform:'translateX('+(delta*14)+'px)'},{opacity:1,transform:'none'}],{duration:540,easing:'cubic-bezier(.22,.75,.22,1)'}),
          ...$$('#qv-title,.qv-price',qv).map(el => el.animate([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:420,easing:'ease-out'}))
        ];
      }
    }
    $('.qv-prev',qv).addEventListener('click', () => browse(-1));
    $('.qv-next',qv).addEventListener('click', () => browse(1));
    $('.qv-nav',qv).hidden = products.length < 2;
    productButtons.forEach((btn,index) => btn.addEventListener('click', () => {
      cancelFlight();
      cancelSwitch();
      returnFocus = btn;
      const source = showProduct(index);
      const start = source.getBoundingClientRect();
      qv.inert = false;
      document.body.classList.add('scroll-lock');
      qv.classList.add('open');
      animateProduct(source, start);
      $('.qv-close', qv).focus({preventScroll:true});
    }));
    addEventListener('resize', cancelFlight);
    qv.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        browse(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (e.key !== 'Tab') return;
      const controls = $$('button', qv).filter(btn => !btn.disabled && !btn.closest('[hidden]'));
      const first = controls[0], last = controls[controls.length-1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    qv.addEventListener('click', e => { if (e.target === qv || e.target.closest('.qv-close')) close(); });
    addEventListener('keydown', e => e.key === 'Escape' && close());
    $$('.qv-sizes button', qv).forEach(s => s.addEventListener('click', () => {
      $$('.qv-sizes button', qv).forEach(x => {
        x.classList.toggle('on', x === s);
        x.setAttribute('aria-pressed', String(x === s));
      });
    }));
    $('.qv-add', qv).addEventListener('click', () => {
      if (!currentCard || !window.ARETE_CART) return close();
      const priceMatches = $('.product-price', currentCard).textContent.match(/£[\d,]+(?:\.\d{1,2})?/g) || [];
      const price = priceMatches.length ? Number(priceMatches.at(-1).replace(/[£,]/g, '')) : NaN;
      if (!Number.isFinite(price)) return;
      const size = $('.qv-sizes button.on', qv)?.textContent || 'M';
      const added = window.ARETE_CART.addToCart({
        name: $('.product-name', currentCard).textContent,
        image: $('img', currentCard).src,
        price, size, qty: 1
      });
      if (!added) return;
      close(false);
      window.ARETE_CART.openCart(returnFocus);
    });
  }
})();

// ---------- Cart (localStorage-backed, shared across every page) ----------
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = 'arete_cart';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = n => '£' + Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });
  // Stored data is untrusted; keep the demo cart within known image and value bounds.
  const normalize = item => {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 180 ||
        !['XS','S','M','L','XL'].includes(item.size) || !Number.isFinite(item.price) ||
        item.price < 0 || item.price > 100000 || !Number.isSafeInteger(item.qty) || item.qty < 1 ||
        typeof item.image !== 'string') return null;
    try {
      const url = new URL(item.image, location.href);
      const imageRoot = new URL('img/', location.href);
      if (url.origin !== imageRoot.origin || !url.pathname.startsWith(imageRoot.pathname) ||
          !/^product[1-6]\.webp$/.test(url.pathname.slice(imageRoot.pathname.length))) return null;
      return {name:item.name, image:url.href, price:item.price, size:item.size, qty:Math.min(item.qty,99)};
    } catch { return null; }
  };
  let memoryCart = [], memoryOnly = false;
  const getCart = () => {
    if (memoryOnly) return memoryCart;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(saved)) memoryCart = saved.map(normalize).filter(Boolean).slice(0,60);
      else if (saved === null) memoryCart = [];
      return memoryCart;
    } catch { return memoryCart; }
  };

  function setCart(items) {
    memoryCart = items;
    try { localStorage.setItem(KEY, JSON.stringify(items)); memoryOnly = false; } catch { memoryOnly = true; }
    renderCart(true);
    updateBadge();
  }
  function addToCart(item) {
    item = normalize(item);
    if (!item) return false;
    const cart = getCart();
    const match = cart.find(i => i.name === item.name && i.size === item.size);
    if (match) match.qty = Math.min(99, match.qty + item.qty); else if (cart.length < 60) cart.push(item); else return false;
    setCart(cart);
    return true;
  }
  function changeQty(i, delta) {
    const cart = getCart();
    if (!cart[i]) return;
    cart[i].qty = Math.min(99, cart[i].qty + delta);
    if (cart[i].qty <= 0) cart.splice(i, 1);
    setCart(cart);
  }
  function removeItem(i) {
    const cart = getCart();
    if (!Number.isInteger(i) || i < 0 || i >= cart.length) return;
    cart.splice(i, 1);
    setCart(cart);
  }
  function updateBadge() {
    const count = getCart().reduce((s, i) => s + i.qty, 0);
    $$('.cart-count').forEach(b => { b.textContent = count; b.classList.toggle('show', count > 0); });
    $$('.cart-icon').forEach(b => b.setAttribute('aria-label', `Cart, ${count} item${count === 1 ? '' : 's'}`));
  }

  const drawer = document.createElement('div');
  drawer.className = 'cart-drawer';
  drawer.innerHTML = `
    <div class="cart-panel" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div class="cart-head">
        <h3>Your Bag</h3>
        <button class="cart-close" type="button" aria-label="Close">&times;</button>
      </div>
      <div class="cart-items"></div>
      <div class="cart-footer">
        <div class="cart-subtotal"><span>Subtotal</span><span class="cart-subtotal-amt" aria-live="polite">£0</span></div>
        <button class="btn-line cart-checkout" type="button">Checkout</button>
      </div>
    </div>`;
  document.body.appendChild(drawer);
  drawer.inert = true;

  // Keyed rows keep controls stable and animate only the values that changed.
  const rowKey = item => JSON.stringify([item.name,item.size]);
  const animate = (el, frames, duration=260) => {
    if (reduce || !drawer.classList.contains('open') || !el.animate) return;
    el.getAnimations?.().forEach(animation => animation.cancel());
    el.animate(frames, {duration, easing:'cubic-bezier(.22,.75,.22,1)'});
  };
  function renderCart(motion = false) {
    const cart = getCart();
    const itemsEl = $('.cart-items', drawer);
    const existing = new Map([...itemsEl.querySelectorAll('.cart-item')].map(row => [row.dataset.key,row]));
    const positions = new Map([...existing].map(([key,row]) => [key,row.getBoundingClientRect().top]));
    const keys = new Set(cart.map(rowKey));
    const active = document.activeElement;
    let focusReplacement = false;
    for (const [key,row] of existing) {
      if (!keys.has(key)) {
        if (row.contains(active)) focusReplacement = true;
        row.remove();
      }
    }
    itemsEl.querySelector('.cart-empty')?.remove();
    cart.forEach((item,i) => {
      const key = rowKey(item);
      let row = existing.get(key);
      const fresh = !row;
      if (fresh) {
        row = document.createElement('div');
        row.className = 'cart-item';
        row.dataset.key = key;
        row.innerHTML = '<img alt=""><div><div class="cart-item-name"></div><div class="cart-item-size"></div><div class="cart-item-qty"><button type="button" data-qty="-1" aria-label="Decrease quantity">&minus;</button><span></span><button type="button" data-qty="1" aria-label="Increase quantity">+</button></div></div><div class="cart-item-right"><div class="cart-item-price"></div><button class="cart-item-remove" type="button">Remove</button></div>';
      }
      const img = $('img',row), qty = $('.cart-item-qty span',row), price = $('.cart-item-price',row);
      const changed = qty.textContent !== String(item.qty);
      if (img.src !== item.image) img.src = item.image;
      $('.cart-item-name',row).textContent = item.name;
      $('.cart-item-size',row).textContent = 'Size ' + item.size;
      qty.textContent = item.qty;
      price.textContent = money(item.price * item.qty);
      $$('[data-qty]',row).forEach(btn => btn.dataset.i = i);
      $('.cart-item-remove',row).dataset.remove = i;
      if (fresh) itemsEl.append(row);
      if (motion && fresh) animate(row,[{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],300);
      else if (motion && changed) {
        animate(qty,[{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],200);
        animate(price,[{opacity:.45,transform:'translateY(3px)'},{opacity:1,transform:'none'}],230);
      }
    });
    if (!cart.length) {
      const empty = document.createElement('p');
      empty.className = 'cart-empty';
      empty.textContent = 'Your bag is empty.';
      itemsEl.append(empty);
      if (motion) animate(empty,[{opacity:0},{opacity:1}],230);
    }
    if (motion) for (const row of itemsEl.querySelectorAll('.cart-item')) {
      if (!positions.has(row.dataset.key)) continue;
      const dy = positions.get(row.dataset.key) - row.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) animate(row,[{transform:'translateY('+dy+'px)'},{transform:'none'}],300);
    }
    const subtotal = $('.cart-subtotal-amt', drawer);
    const next = money(cart.reduce((sum,i) => sum + i.price*i.qty,0));
    if (subtotal.textContent !== next) {
      subtotal.textContent = next;
      if (motion) animate(subtotal,[{opacity:.45,transform:'translateY(3px)'},{opacity:1,transform:'none'}],240);
    }
    $('.cart-checkout',drawer).disabled = !cart.length;
    if (focusReplacement) $('.cart-close',drawer).focus({preventScroll:true});
  }

  drawer.addEventListener('click', e => {
    const qtyBtn = e.target.closest('[data-qty]');
    if (qtyBtn) return changeQty(+qtyBtn.dataset.i, +qtyBtn.dataset.qty);
    const rmBtn = e.target.closest('[data-remove]');
    if (rmBtn) return removeItem(+rmBtn.dataset.remove);
    if (e.target === drawer || e.target.closest('.cart-close')) closeCart();
  });
  // demo checkout, no money or orders involved
  const checkoutModal = document.createElement('div');
  checkoutModal.className = 'demo-checkout';
  checkoutModal.innerHTML = `
    <div class="demo-checkout-box" role="dialog" aria-modal="true" aria-labelledby="demo-checkout-title">
      <button class="demo-checkout-close" type="button" aria-label="Close preview">&times;</button>
      <span class="demo-checkout-label">ARETE PRIVATE COLLECTION</span>
      <h2 id="demo-checkout-title">Your bag, previewed.</h2>
      <p>Explore the collection and refine your selection. Checkout is a portfolio demonstration, so no payment is taken and no order is placed.</p>
      <div class="demo-checkout-summary"><span>BAG SUBTOTAL</span><strong class="demo-checkout-amount"></strong></div>
      <button class="btn-line demo-checkout-return" type="button">RETURN TO YOUR BAG</button>
    </div>`;
  document.body.appendChild(checkoutModal);
  const checkoutTrigger = $('.cart-checkout', drawer);
  const closeCheckoutPreview = () => {
    checkoutModal.classList.remove('open');
    checkoutTrigger.focus();
  };
  checkoutTrigger.addEventListener('click', () => {
    if (!getCart().length) return;
    $('.demo-checkout-amount', checkoutModal).textContent =
      money(getCart().reduce((sum, item) => sum + item.price * item.qty, 0));
    checkoutModal.classList.add('open');
    $('.demo-checkout-close', checkoutModal).focus();
  });
  checkoutModal.addEventListener('click', e => {
    if (e.target === checkoutModal || e.target.closest('.demo-checkout-close, .demo-checkout-return'))
      closeCheckoutPreview();
  });
  checkoutModal.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const closeBtn = $('.demo-checkout-close', checkoutModal);
    const returnBtn = $('.demo-checkout-return', checkoutModal);
    if (e.shiftKey && document.activeElement === closeBtn) {
      e.preventDefault(); returnBtn.focus();
    } else if (!e.shiftKey && document.activeElement === returnBtn) {
      e.preventDefault(); closeBtn.focus();
    }
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && checkoutModal.classList.contains('open')) {
      e.stopImmediatePropagation();
      closeCheckoutPreview();
    }
  });

  let cartReturnFocus = null;
  function openCart(trigger = document.activeElement) {
    if (drawer.classList.contains('open')) return;
    cartReturnFocus = trigger;
    renderCart();
    drawer.inert = false;
    drawer.classList.add('open');
    document.body.classList.add('scroll-lock');
    $('.cart-close',drawer).focus({preventScroll:true});
  }
  function closeCart() {
    drawer.classList.remove('open');
    drawer.inert = true;
    document.body.classList.remove('scroll-lock');
    cartReturnFocus?.focus?.({preventScroll:true});
  }
  $$('.cart-icon').forEach(btn => btn.addEventListener('click', () => openCart(btn)));
  drawer.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || checkoutModal.classList.contains('open')) return;
    const controls = $$('button:not(:disabled)',drawer);
    const first = controls[0], last = controls[controls.length-1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) { renderCart(); updateBadge(); } });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer.classList.contains('open') &&
        !checkoutModal.classList.contains('open')) closeCart();
  });

  window.ARETE_CART = { addToCart, openCart, closeCart };
  renderCart();
  updateBadge();
})();

// ---------- Additional micro-interactions ----------
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Original magnetic buttons, limited to fine-pointer devices.
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  if (!reduce) {
    $$('.btn-line, .btn-outline').forEach(btn => {
      const strength = 0.35;
      btn.addEventListener('mousemove', e => {
        if (!finePointer.matches || btn.disabled) return;
        const r = btn.getBoundingClientRect();
        const mx = (e.clientX - r.left - r.width / 2) * strength;
        const my = (e.clientY - r.top - r.height / 2) * strength;
        btn.style.setProperty('--mx', mx.toFixed(1) + 'px');
        btn.style.setProperty('--my', my.toFixed(1) + 'px');
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      });
    });
  }

  // Sliding pill nav indicator
  const nav = $('.pill-nav');
  if (nav) {
    const items = $$('.pill-item', nav);
    const indicator = document.createElement('div');
    indicator.className = 'pill-indicator';
    nav.insertBefore(indicator, nav.firstChild);

    const resting = $('.pill-item.grey', nav) || items[0];
    let hovered = null;
    const moveTo = el => {
      if (!el || !el.offsetWidth) return;
      indicator.style.width = el.offsetWidth + 'px';
      indicator.style.transform = `translateX(${el.offsetLeft - indicator.offsetLeft}px)`;
    };
    const settle = () => moveTo(hovered || items.find(item => item.matches(':focus-visible')) || resting);
    settle();
    // Commit the initial position before enabling movement; no slide from zero.
    void indicator.offsetWidth;
    nav.classList.add('indicator-on');
    addEventListener('resize', settle);
    document.fonts?.ready.then(settle).catch(() => {});
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(settle);
      items.forEach(item => observer.observe(item));
    }
    items.forEach(item => {
      item.addEventListener('pointerenter', e => {
        if (e.pointerType === 'touch') return;
        hovered = item;
        settle();
      });
      item.addEventListener('focus', settle);
    });
    nav.addEventListener('pointerleave', () => { hovered = null; settle(); });
    nav.addEventListener('focusout', () => requestAnimationFrame(settle));
  }
})();

// ---------- Booking / inquiry modal ----------
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const triggers = $$('[data-booking]');
  if (!triggers.length) return;

  const CLASS_OPTIONS = [
    'Pilates — with Claire', 'Boxing — with Andre', 'Spin — with Marcela',
    'Endurance Run Club — with Marcus', 'Powerlifting Fundamentals',
    'Strength & Conditioning Circuit', 'Mindful Mobility', 'Restorative Yoga Flow',
    'Core Dynamics', 'High-Performance Running Drills', 'Boxing Technique & Conditioning',
    'Pilates Sculpt', 'Spin Endurance Ride', 'HIIT Power 45'
  ];
  const TIER_OPTIONS = ['Monthly Membership', 'ARETE SILVER', 'ARETE BLACK'];

  // demo only, no booking data leaves the page
  const overlay = document.createElement('div');
  overlay.className = 'bk';
  document.body.appendChild(overlay);

  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function render(type, meta) {
    const isClass = type === 'class';
    const classOpts = CLASS_OPTIONS.map(c =>
      `<option value="${escapeHtml(c)}"${c === meta.class ? ' selected' : ''}>${escapeHtml(c)}</option>`
    ).join('');
    const tierOpts = TIER_OPTIONS.map(t =>
      `<option value="${escapeHtml(t)}"${t === meta.tier ? ' selected' : ''}>${escapeHtml(t)}</option>`
    ).join('');
    const isFounders = meta.tier === 'ARETE BLACK';

    overlay.innerHTML = `
      <div class="bk-box" role="dialog" aria-modal="true" aria-labelledby="bk-title">
        <button class="bk-close" type="button" aria-label="Close">&times;</button>
        <span class="bk-badge">${isClass ? 'Class Booking' : (isFounders ? 'Invitation Only' : 'Membership Inquiry')}</span>
        <h3 class="bk-title" id="bk-title">${isClass ? 'Preview a class' : (isFounders ? "ARETE BLACK Preview" : 'Explore membership')}</h3>
        <p class="bk-sub">${isClass
          ? "Explore a class enquiry. This preview does not reserve a place."
          : (isFounders
              ? "Preview the private ARETE BLACK application. Nothing is sent."
              : "Explore a membership enquiry. This is a portfolio demonstration.")}</p>

        <form class="bk-form" novalidate>
          <input class="bk-hp" tabindex="-1" autocomplete="off" name="bot-field">
          <div class="bk-row2">
            <div class="bk-field">
              <label for="bk-name">Full name</label>
              <input id="bk-name" name="name" type="text" required autocomplete="name">
            </div>
            <div class="bk-field">
              <label for="bk-email">Email</label>
              <input id="bk-email" name="email" type="email" required autocomplete="email">
            </div>
          </div>
          <div class="bk-field">
            <label for="bk-phone">Phone <span style="opacity:.6">(optional)</span></label>
            <input id="bk-phone" name="phone" type="tel" autocomplete="tel">
          </div>

          ${isClass ? `
            <div class="bk-row2">
              <div class="bk-field">
                <label for="bk-class">Class</label>
                <select id="bk-class" name="class" required>
                  <option value="" disabled${meta.class ? '' : ' selected'}>Select a class</option>
                  ${classOpts}
                </select>
              </div>
              <div class="bk-field">
                <label for="bk-date">Preferred date</label>
                <input id="bk-date" name="preferred_date" type="date">
              </div>
            </div>
            <div class="bk-field">
              <label for="bk-notes">Notes <span style="opacity:.6">(optional)</span></label>
              <textarea id="bk-notes" name="notes" placeholder="Anything we should know — injuries, experience level, etc."></textarea>
            </div>
          ` : `
            <div class="bk-field">
              <label for="bk-tier">Membership tier</label>
              <select id="bk-tier" name="tier" required>${tierOpts}</select>
            </div>
            <div class="bk-field">
              <label for="bk-source">How did you hear about ARETE?</label>
              <select id="bk-source" name="source">
                <option value="">Prefer not to say</option>
                <option>Referral</option>
                <option>Instagram</option>
                <option>Google</option>
                <option>Walked past the club</option>
                <option>Other</option>
              </select>
            </div>
            <div class="bk-field">
              <label for="bk-details">${isFounders ? "What are you looking for?" : "Anything we should know?"} <span style="opacity:.6">(optional)</span></label>
              <textarea id="bk-details" name="details" placeholder="${isFounders ? 'Training goals, schedule, what draws you to ARETE BLACK…' : 'Goals, preferred hours, questions for us…'}"></textarea>
            </div>
          `}

          <button class="bk-submit" type="submit">${isClass ? 'PREVIEW CLASS ENQUIRY' : (isFounders ? 'PREVIEW APPLICATION' : 'PREVIEW MEMBERSHIP ENQUIRY')}</button>
          <p class="bk-demo-note">Demo experience. No booking or application will be submitted.</p>
        </form>
      </div>`;

    const form = $('.bk-form', overlay);
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (form.elements['bot-field'].value) return;
      if (!form.checkValidity()) return form.reportValidity();
      showSuccess(isClass);
    });
  }

  function showSuccess(isClass) {
    $('.bk-box', overlay).innerHTML = `
      <button class="bk-close" type="button" aria-label="Close">&times;</button>
      <div class="bk-success">
        <svg width="46" height="46" viewBox="0 0 46 46" fill="none"><circle cx="23" cy="23" r="22" stroke="#f5f3ee" stroke-width="1.4"/><path d="M14 23.5l6 6L32 17" stroke="#f5f3ee" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <h3 id="bk-title">${isClass ? "Class enquiry previewed" : 'Enquiry preview complete'}</h3>
        <p>${isClass
          ? "No class was booked and no information was sent. This is a portfolio demonstration."
          : "No application was sent or stored. This is a portfolio demonstration."}</p>
      </div>`;
  }

  function open(btn) {
    const type = btn.dataset.booking;
    render(type, { class: btn.dataset.class || '', tier: btn.dataset.tier || '' });
    overlay.classList.add('open');
    document.body.classList.add('scroll-lock');
    setTimeout(() => $('.bk-form input, .bk-form select', overlay)?.focus(), 350);
  }
  function close() {
    overlay.classList.remove('open');
    document.body.classList.remove('scroll-lock');
  }

  triggers.forEach(btn => btn.addEventListener('click', () => open(btn)));
  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('.bk-close')) close();
  });
  addEventListener('keydown', e => e.key === 'Escape' && overlay.classList.contains('open') && close());
})();


// newsletter preview, no emails get sent
document.querySelectorAll('.newsletter-form').forEach(form => {
  const email = form.querySelector('input[type="email"]');
  const feedback = form.querySelector('.newsletter-feedback');
  form.addEventListener('submit', e => {
    e.preventDefault();
    email.value = email.value.trim();
    if (!email.checkValidity()) {
      feedback.textContent = 'Enter a valid email address to preview the subscription.';
      feedback.dataset.state = 'error';
      email.focus();
      return;
    }
    feedback.dataset.state = 'success';
    feedback.textContent = 'Preview complete. No email was sent or stored.';
    email.value = '';
  });
  form.addEventListener('reset', () => {
    feedback.textContent = '';
    feedback.removeAttribute('data-state');
  });
});
