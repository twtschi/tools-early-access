(function () {
  'use strict';

  var cfg = window.VENTURE_CONFIG || {};
  var PROJECT = cfg.project || 'unknown';
  var isLocal = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
  var params = new URLSearchParams(location.search);
  var ENDPOINT = (isLocal && params.get('tracker')) ? params.get('tracker') : (cfg.trackerEndpoint || '');
  var ALLOW_LOCAL_TEST = isLocal && params.get('test') === '1';

  function isLikelyBot() {
    if (ALLOW_LOCAL_TEST) return false;
    var ua = navigator.userAgent || '';
    if (navigator.webdriver) return true;
    if (/bot|crawler|spider|slackbot|discordbot|twitterbot|facebookexternalhit|linkedinbot|whatsapp|telegrambot|preview|lighthouse|headless|curl|wget|python-requests/i.test(ua)) {
      return true;
    }
    return false;
  }

  function getSessionId() {
    var key = 'vs_sid_' + PROJECT;
    try {
      var sid = sessionStorage.getItem(key);
      if (!sid) {
        sid = 's_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        sessionStorage.setItem(key, sid);
      }
      return sid;
    } catch (_) {
      return 's_' + Math.random().toString(36).slice(2, 10);
    }
  }

  function shortUa() {
    var ua = navigator.userAgent || '';
    return ua.slice(0, 110);
  }

  function basePayload(eventType, extra) {
    var p = {
      project: PROJECT,
      event_type: eventType,
      session_id: getSessionId(),
      referrer: (document.referrer || '').slice(0, 240),
      utm_source: params.get('utm_source') || '',
      utm_medium: params.get('utm_medium') || '',
      utm_campaign: params.get('utm_campaign') || '',
      user_agent_short: shortUa(),
      page_url: (location.origin + location.pathname).slice(0, 240)
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
    }
    return p;
  }

  function recordLocally(payload) {
    try {
      var k = 'vs_local_events_' + PROJECT;
      var list = JSON.parse(localStorage.getItem(k) || '[]');
      list.push({ ts: new Date().toISOString(), payload: payload });
      localStorage.setItem(k, JSON.stringify(list.slice(-50)));
    } catch (_) {}
  }

  function sendEvent(payload) {
    recordLocally(payload);
    if (!ENDPOINT) {
      return Promise.resolve({ ok: true, mode: 'local_preview_only' });
    }
    return fetch(ENDPOINT, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      keepalive: true
    }).then(function (res) {
      return res.json().catch(function () { return { ok: res.ok }; });
    }).catch(function () {
      // Fallback for strict browsers on Apps Script redirects
      return fetch(ENDPOINT, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        keepalive: true
      }).then(function () {
        return { ok: true, mode: 'no_cors_fallback' };
      });
    });
  }

  // 1. Page view (once per visible non-bot session)
  function trackPageView() {
    if (isLikelyBot()) return;
    if (document.visibilityState === 'hidden' && !ALLOW_LOCAL_TEST) {
      document.addEventListener('visibilitychange', function onVis() {
        if (document.visibilityState === 'visible') {
          document.removeEventListener('visibilitychange', onVis);
          trackPageView();
        }
      });
      return;
    }
    var pvKey = 'vs_pv_' + PROJECT;
    try {
      if (sessionStorage.getItem(pvKey)) return;
      sessionStorage.setItem(pvKey, '1');
    } catch (_) {}
    sendEvent(basePayload('page_view'));
  }

  // 2. Interactive 3-state gcd wire inspector
  document.querySelectorAll('[data-wire]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-wire');
      document.querySelectorAll('[data-wire]').forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-wire-panel]').forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-wire-panel') !== target;
      });
    });
  });

  // 3. Interactive CLI / API / MCP command tabs + Copy button
  var statusLabels = {
    cli: 'Live on GitHub (MIT)',
    api: 'Agency Pro · Early Access (EU)',
    mcp: 'Agency Pro · Early Access (MCP)'
  };
  var terminalStatus = document.getElementById('terminal-status');
  var activeCodeTab = 'cli';

  document.querySelectorAll('.tab-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-tab');
      activeCodeTab = target;
      document.querySelectorAll('.tab-btn').forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-panel]').forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-panel') !== target;
      });
      if (terminalStatus && statusLabels[target]) {
        terminalStatus.textContent = statusLabels[target];
      }
    });
  });

  var copyBtn = document.getElementById('copy-cli-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var activePre = document.querySelector('[data-panel="' + activeCodeTab + '"]');
      if (!activePre) return;
      var text = activePre.innerText || activePre.textContent || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copyBtn.textContent = 'Copied';
          setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1400);
        }).catch(function () {});
      }
    });
  }

  // 4. Interactive White-Label Report Showcase tabs
  document.querySelectorAll('.report-tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-report');
      document.querySelectorAll('.report-tab').forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-report-panel]').forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-report-panel') !== target;
      });
    });
  });

  // 5. Painted-Door CTA & Early Access modal
  var modal = document.getElementById('waitlist-modal');
  var closeBtn = document.getElementById('modal-close');
  var form = document.getElementById('waitlist-form');
  var statusMsg = document.getElementById('status-msg');
  var submitBtn = document.getElementById('submit-btn');

  var fieldPlan = document.getElementById('field-plan');
  var fieldPrice = document.getElementById('field-price');
  var fieldCta = document.getElementById('field-cta');
  var fieldFeature = document.getElementById('field-feature');
  var modalTitle = document.getElementById('modal-title');

  function openModal(plan, price, ctaId, feature) {
    fieldPlan.value = plan || '';
    fieldPrice.value = price || '';
    fieldCta.value = ctaId || '';
    if (feature && fieldFeature) {
      for (var i = 0; i < fieldFeature.options.length; i++) {
        if (fieldFeature.options[i].value === feature) {
          fieldFeature.selectedIndex = i;
          break;
        }
      }
    }
    modalTitle.textContent = price ? ('Request Early Access (' + price + ')') : 'Request Early Access';
    statusMsg.className = 'status-msg';
    statusMsg.textContent = '';
    modal.classList.add('open');
    var emailInput = document.getElementById('field-email');
    if (emailInput) emailInput.focus();
  }

  function closeModal() {
    modal.classList.remove('open');
  }

  document.querySelectorAll('[data-cta]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      var ctaId = el.getAttribute('data-cta');
      var plan = el.getAttribute('data-plan');
      var price = el.getAttribute('data-price');
      var feature = el.getAttribute('data-feature');

      if ((e.isTrusted || ALLOW_LOCAL_TEST) && !isLikelyBot()) {
        sendEvent(basePayload('cta_click', {
          cta_id: ctaId,
          plan: plan,
          price_anchor: price,
          primary_feature: feature
        }));
      }
      openModal(plan, price, ctaId, feature);
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) closeModal();
  });

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      var email = String(fd.get('email') || '').trim();
      if (!email || email.indexOf('@') < 1) {
        statusMsg.className = 'status-msg err';
        statusMsg.textContent = 'Please enter a valid work email.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      var payload = basePayload('waitlist_submit', {
        _hp: String(fd.get('_hp') || ''),
        email: email,
        plan: String(fd.get('plan') || ''),
        price_anchor: String(fd.get('price_anchor') || ''),
        cta_id: String(fd.get('cta_id') || ''),
        primary_feature: String(fd.get('primary_feature') || ''),
        scale: String(fd.get('scale') || ''),
        notes: String(fd.get('notes') || '').trim()
      });

      sendEvent(payload).then(function (res) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Join Early Access List';
        if (res && res.ok) {
          statusMsg.className = 'status-msg ok';
          statusMsg.textContent = 'You are on the Early Access list for ' + (payload.price_anchor || 'Pro') + '. We will email ' + email + ' as soon as your batch opens — meanwhile, you can try the MIT CLI on GitHub right now.';
          form.reset();
        } else {
          statusMsg.className = 'status-msg err';
          statusMsg.textContent = 'Could not submit right now. Please try again in a moment.';
        }
      }).catch(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Join Early Access List';
        statusMsg.className = 'status-msg err';
        statusMsg.textContent = 'Network error. Please try again.';
      });
    });
  }

  trackPageView();
})();
