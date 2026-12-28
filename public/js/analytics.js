// Opt in from a page's own analytics-ready listener. No network on inclusion.
(() => {
  if (window.siteAnalytics) return;
  const id = 'G-NB7LTYMNQJ';
  const origin = 'https://sethabstract.com';
  let started = false;

  // Only known public campaign labels, never free-form parameters or click IDs.
  function attribution() {
    const query = new URLSearchParams(location.search);
    const fields = {};
    const allowed = {
      source: ['instagram', 'facebook', 'ig', 'fb', 'google', 'newsletter', 'tiktok', 'youtube'],
      medium: ['email', 'social', 'paid_social', 'cpc', 'organic', 'referral'],
      campaign: ['mail', 'abstract_post', 'the_abstract_post', 'january', 'death_rebirth']
    };
    for (const [key, labels] of Object.entries(allowed)) {
      const label = labels.find(value => value === query.get('utm_' + key));
      if (label) fields[key === 'campaign' ? 'campaign_name' : 'campaign_' + key] = label;
    }
    return fields;
  }

  function start({ path, mode = 'page', metadata = {} }) {
    const mock = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && Array.isArray(window.analyticsMock);
    let blocked = false;
    function permitted() {
      return !blocked && (mock || location.origin === origin) && location.pathname === path &&
        !window['ga-disable-' + id] && !navigator.globalPrivacyControl &&
        navigator.doNotTrack !== '1' && window.doNotTrack !== '1' && window.analyticsAllowed !== false;
    }
    if (started || !permitted() || !['page', 'detailed'].includes(mode)) return;
    started = true;
    if (!mock) {
      window.dataLayer ??= [];
      if (!Array.isArray(window.dataLayer)) return;
      window.gtag ??= function gtag() { window.dataLayer.push(arguments); };
      if (typeof window.gtag !== 'function') return;
    }
    const queue = mock ? window.analyticsMock : window.dataLayer;
    const configs = queue.filter(entry => entry?.[0] === 'config' && entry[1] === id);
    const viewed = queue.some(entry => entry?.[0] === 'event' && entry[1] === 'page_view' &&
      (!entry[2]?.send_to || entry[2].send_to === id));
    function command() {
      try {
        if (!permitted()) return;
        if (mock) queue.push(arguments);
        else window.gtag(...arguments);
      } catch { blocked = true; }
    }
    const context = {
      page_location: origin + path, page_referrer: '',
      page_version: metadata.page_version, edition: metadata.edition,
      ...attribution()
    };
    if (document.referrer) {
      try {
        const ref = new URL(document.referrer);
        if ([origin, 'https://www.google.com', 'https://www.instagram.com', 'https://www.facebook.com', 'https://l.instagram.com'].includes(ref.origin)) {
          context.page_referrer = ref.origin + '/';
        }
      } catch { /* Omit malformed referrers. */ }
    }
    // Leave analytics storage to the tag and any existing consent policy.
    command('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
    });
    command('set', 'ads_data_redaction', true);
    if (!queue.some(entry => entry?.[0] === 'js')) command('js', new Date());
    const privacy = {
      allow_google_signals: false, allow_ad_personalization_signals: false, allow_enhanced_conversions: false
    };
    if (configs.length) command('set', privacy);
    else command('config', id, { ...context, ...privacy, send_page_view: false });
    // A previous config without send_page_view:false already requests a view.
    if (!viewed && configs.every(entry => entry[2]?.send_page_view === false)) {
      command('event', 'page_view', { ...context, send_to: id });
    }
    if (!mock && permitted() && !document.querySelector('script[src^="https://www.googletagmanager.com/gtag/js"]')) {
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
      document.head.append(tag);
    }
    if (mode === 'page') return;

    // Internal callers supply only static vocabulary, never text, URLs or form inputs.
    function event(name, params = {}) {
      try {
        if (!/^[a-z][a-z0-9_]{0,39}$/.test(name) || name === 'page_view' || name === 'purchase') return;
        const data = { ...context, send_to: id };
        for (const key of ['action_label', 'section_id', 'item_id', 'carousel_direction', 'mail_offer', 'cta_position', 'shipping_region', 'error_stage']) {
          if (/^[a-z][a-z0-9_]{0,39}$/.test(params[key] || '')) data[key] = params[key];
        }
        if (Number.isInteger(params.active_seconds)) data.active_seconds = params.active_seconds;
        command('event', name, data);
      } catch { /* Ignore malformed events. */ }
    }

    function actions(name, labels) {
      document.addEventListener('click', e => {
        for (const [selector, action_label] of Object.entries(labels)) {
          if (e.target.closest(selector)) {
            event(name, { action_label });
            break;
          }
        }
      });
    }

    const waiting = new Map();
    let suspended = false;
    let frame = 0;
    let depthCheck = () => {};
    const foreground = () => !suspended && document.visibilityState === 'visible';
    function check() {
      frame = 0;
      const active = foreground() && !document.querySelector('dialog[open]');
      for (const [node, record] of waiting) {
        const r = node.getBoundingClientRect();
        const height = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
        const width = Math.min(innerWidth, r.right) - Math.max(0, r.left);
        const exposed = active && r.height && r.width && node.getAttribute('aria-hidden') !== 'true' &&
          getComputedStyle(node).visibility === 'visible' && height >= .5 * Math.min(innerHeight, r.height) &&
          width >= .5 * Math.min(innerWidth, r.width);
        if (!exposed) {
          clearTimeout(record.timer);
          record.since = null;
        } else if (record.since === null) {
          record.since = performance.now();
          record.timer = setTimeout(schedule, record.delay);
        } else if (performance.now() - record.since >= record.delay) {
          waiting.delete(node);
          record.callback();
        } else {
          clearTimeout(record.timer);
          record.timer = setTimeout(schedule, record.delay - (performance.now() - record.since));
        }
      }
      if (active) depthCheck();
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(check);
    }
    function visible(node, callback, delay = 1000) {
      waiting.set(node, { callback, delay, since: null });
      schedule();
    }
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    addEventListener('load', schedule);
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
    new MutationObserver(records => {
      for (const record of records) {
        const target = waiting.get(record.target);
        if (target) {
          clearTimeout(target.timer);
          target.since = null;
        }
      }
      schedule();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-hidden', 'open'] });

    function engagement(prefix) {
      const depths = [10, 25, 50, 75, 90, 100];
      depthCheck = () => {
        const root = document.scrollingElement;
        const range = root.scrollHeight - root.clientHeight;
        if (range <= 0 || root.scrollTop <= 0) return;
        const percent = range - root.scrollTop <= 2 ? 100 : 100 * root.scrollTop / range;
        while (depths.length && percent >= depths[0]) event(`${prefix}_scroll_${depths.shift()}`);
      };
      const seconds = [3, 10, 20, 30, 60, 120];
      let elapsed = 0;
      let since = null;
      let timer;
      function tick() {
        clearTimeout(timer);
        const now = performance.now();
        if (since !== null) elapsed += now - since;
        since = foreground() ? now : null;
        while (seconds.length && elapsed >= seconds[0] * 1000) {
          event(prefix + '_active_time', { active_seconds: seconds.shift() });
        }
        if (seconds.length && since !== null) timer = setTimeout(tick, seconds[0] * 1000 - elapsed);
        if (frame) cancelAnimationFrame(frame);
        check();
      }
      document.addEventListener('visibilitychange', tick);
      addEventListener('pagehide', () => { suspended = true; tick(); });
      addEventListener('pageshow', () => { suspended = false; tick(); });
      tick();
    }
    return { event, actions, visible, engagement };
  }
  window.siteAnalytics = { start };
  document.dispatchEvent(new Event('analytics-ready'));
})();
