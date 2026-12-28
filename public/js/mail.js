(() => {
  // Paste the four public checkout links copied from Square Dashboard.
  // Each link should open the matching offer and shipping item.
  const squareCheckout = {
    membership: {
      us: "https://square.link/u/jJwnYE9A", // Monthly subscription, U.S. shipping included
      international: "https://square.link/u/nynbYxJO" // Monthly subscription, international shipping
    },
    gift: {
      us: "https://square.link/u/8PlSpe03", // Three-month gift, U.S. shipping included
      international: "https://square.link/u/tCUNIVmZ" // Three-month gift, international shipping
    }
  };

  const carousel = document.querySelector(".mail-carousel");
  const slides = [...carousel.querySelectorAll(".mail-slide")];
  const controls = carousel.querySelector(".mail-controls");
  const status = carousel.querySelector(".mail-carousel-status");
  let current = 0;
  const page = document.querySelector('.mail-product [data-page-version]');
  const dialog = document.querySelector('.mail-dialog');
  let track = () => {};
  let offer = {};
  let dismissed = false;

  if (page) {
    if (page.dataset.mailReady) return;
    page.dataset.mailReady = 'true';
    dialog.querySelector('form').addEventListener('submit', () => {
      dismissed = true;
      track('mail_checkout_back', offer);
    });
    dialog.addEventListener('close', () => {
      if (!dismissed) track('mail_dialog_close', offer);
    });

    function startAnalytics() {
      const analytics = window.siteAnalytics.start({
        path: '/mail/', mode: 'detailed',
        metadata: {
          page_version: page.dataset.pageVersion,
          edition: page.querySelector('[data-edition]')?.dataset.edition
        }
      });
      if (!analytics) return;
      track = (name, params) => {
        try { analytics.event(name, params); } catch { /* Keep controls independent of analytics. */ }
      };
      analytics.engagement('mail');
      analytics.actions('mail_action', {
        '#site-header [data-page="home"]': 'home', '#site-header [data-page="music"]': 'music',
        '#site-header [data-page="shop"]': 'shop', '#site-header [data-page="media"]': 'media',
        ...Object.fromEntries(['instagram', 'tiktok', 'facebook', 'youtube'].map(name =>
          [`#site-footer a[aria-label="${name}" i]`, name]))
      });
      page.querySelectorAll('[data-section]').forEach(section => {
        analytics.visible(section, () => track('mail_section_view', { section_id: section.dataset.section }));
      });
      slides.forEach(slide => {
        analytics.visible(slide, () => track('mail_item_view', { item_id: slide.dataset.item }), 350);
      });
      const hero = page.querySelector('.mail-hero-image');
      if (!hero) return;
      function reportImage() {
        if (!hero.complete) return;
        hero.removeEventListener('load', reportImage);
        hero.removeEventListener('error', reportImage);
        track(hero.naturalWidth ? 'mail_hero_loaded' : 'mail_hero_image_error');
      }
      hero.addEventListener('load', reportImage);
      hero.addEventListener('error', reportImage);
      reportImage();
    }

    function connectAnalytics() {
      if (!window.siteAnalytics?.start) return;
      document.removeEventListener('analytics-ready', connectAnalytics);
      try { startAnalytics(); } catch { /* Optional helper: checkout must still bind. */ }
    }
    document.addEventListener('analytics-ready', connectAnalytics);
    connectAnalytics();
  }

  function showSlide(index) {
    const step = index - current;
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, position) => {
      slide.setAttribute('aria-hidden', String(position !== current));
    });
    status.textContent = `${current + 1} of ${slides.length}`;
    if (step) track('mail_carousel_click', {
      carousel_direction: step > 0 ? 'next' : 'previous', item_id: slides[current].dataset.item
    });
  }

  if (slides.length > 1) {
    showSlide(0);
    carousel.classList.add('is-ready');
    controls.hidden = false;
    controls.querySelectorAll('[data-mail-step]').forEach((button) => {
      button.addEventListener('click', () => showSlide(current + Number(button.dataset.mailStep)));
    });
    controls.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      showSlide(current + (event.key === 'ArrowLeft' ? -1 : 1));
    });
  }

  const checkoutOffer = dialog.querySelector('[data-mail-checkout-offer]');
  const membershipNote = dialog.querySelector('#mail-membership-note');
  const giftNote = dialog.querySelector('#mail-gift-note');
  const checkoutStatus = dialog.querySelector('[data-mail-checkout-status]');

  document.querySelectorAll('[data-mail-plan]').forEach((button) => {
    button.addEventListener('click', () => {
      const { mailPlan } = button.dataset;
      const isMembership = mailPlan === 'membership';
      dismissed = false;
      offer = { mail_offer: mailPlan, cta_position: button.closest('[data-mail-cta-position]')?.dataset.mailCtaPosition };
      track('mail_cta_click', offer);
      dialog.dataset.mailPlan = mailPlan;
      checkoutOffer.textContent = isMembership ? 'Monthly mail club' : 'Three-month gift';
      membershipNote.hidden = !isMembership;
      giftNote.hidden = isMembership;
      dialog.setAttribute('aria-describedby', isMembership ? membershipNote.id : giftNote.id);
      checkoutStatus.textContent = '';
      try {
        dialog.showModal();
        if (dialog.open) track('mail_dialog_open', offer);
      } catch (error) {
        track('mail_checkout_error', { ...offer, error_stage: 'dialog' });
        throw error;
      }
    });
  });

  dialog.querySelectorAll('[data-mail-destination]').forEach((button) => {
    button.addEventListener('click', () => {
      const { mailDestination } = button.dataset;
      offer = { ...offer, shipping_region: mailDestination };
      const checkoutUrl = squareCheckout[dialog.dataset.mailPlan]?.[mailDestination]?.trim();
      if (!checkoutUrl) {
        const destination = mailDestination === 'us' ? 'U.S.' : 'International';
        checkoutStatus.textContent = `${destination} checkout is coming soon.`;
        track('mail_checkout_click', offer);
        track('mail_checkout_error', { ...offer, error_stage: 'mapping' });
        return;
      }

      // No tracking on the critical path to opening the tab. Null is normal with noopener.
      let failed = false;
      try {
        window.open(checkoutUrl, '_blank', 'noopener');
        dismissed = true;
      } catch (error) {
        failed = true;
        throw error;
      } finally {
        track('mail_checkout_click', offer);
        track('mail_square_handoff', offer);
        if (failed) track('mail_checkout_error', { ...offer, error_stage: 'open' });
      }
      // A thrown open propagates past this point; a null return still counts.
      trackCheckout();
    });
  });

  let pixel;
  function trackCheckout() {
    try {
      // Analytics permission alone is not advertising consent.
      if (!page || location.origin !== 'https://sethabstract.com' || location.pathname !== '/mail/' ||
          window.advertisingAllowed !== true || window.analyticsAllowed === false ||
          window['ga-disable-G-NB7LTYMNQJ'] || navigator.globalPrivacyControl ||
          navigator.doNotTrack === '1' || window.doNotTrack === '1') return;

      const id = '4655535841384040';
      if (!pixel) {
        // Don't take over an unknown installation or initialize it twice.
        if (window.fbq || window._fbq) return;
        pixel = function () {
          if (pixel.callMethod) pixel.callMethod.apply(pixel, arguments);
          else pixel.queue.push(arguments);
        };
        pixel.push = pixel;
        pixel.loaded = true;
        pixel.version = '2.0';
        pixel.queue = [];
        window.fbq = window._fbq = pixel;
        pixel('set', 'autoConfig', false, id);
        pixel('init', id);

        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        document.head.append(script);
      }
      pixel('trackSingle', id, 'InitiateCheckout');
    } catch { /* Optional advertising must never interrupt checkout. */ }
  }
})();
