// ==Antigravity Quota HUD Mod v1.0.4==
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  const SCRIPT_ID = 'ag-quota-hud-injected-script';
  const existing = document.getElementById(SCRIPT_ID);
  if (existing) {
    existing.remove();
  }

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.textContent = `
    (() => {
      if (typeof window.__AG_QUOTA_HUD_CLEANUP__ === 'function') {
        try { window.__AG_QUOTA_HUD_CLEANUP__(); } catch (e) {}
      }

      const HUD_ID = 'ag-quota-hud-root';
      const STORAGE_KEY_COLLAPSED = 'ag-quota-hud-collapsed';
      const AUTO_REFRESH_DELAYS_MS = [3000, 7000];
      const FETCH_COOLDOWN_MS = 2500;
      const ERROR_BACKOFF_MS = 5 * 60 * 1000;
      const TURN_ACTIVE_TTL_MS = 10 * 60 * 1000;
      const TURN_TRIGGER_RE = new RegExp('LanguageServerService/(?:SendUserCascadeMessage|StartCascade|Proceed|Resume|Retry|Approve|Reject|Submit)', 'i');

      let cachedData = window.__AG_QUOTA_CACHE__ || null;
      let isDestroyed = false;
      let isCollapsed = false;
      let lastFetchAt = 0;
      let forceBackoffUntil = 0;
      let turnActiveUntil = 0;
      let postResponseTimers = [];
      let origFetchRef = null;
      let wrappedFetchRef = null;
      try {
        isCollapsed = localStorage.getItem(STORAGE_KEY_COLLAPSED) === 'true';
      } catch (e) {}

      function formatPctValue(val) {
        const rounded = (Math.round(val * 10) / 10) || 0;
        return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
      }

      const METER_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; display:inline-block; vertical-align:middle; margin-right:6px; color:#9ca3af;"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>';
      const CHEVRON_DOWN_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><polyline points="6 9 12 15 18 9"/></svg>';
      const CHEVRON_RIGHT_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b7280" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><polyline points="9 18 15 12 9 6"/></svg>';

      const JA_DAYS = ['日', '月', '火', '水', '木', '金', '土'];
      const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

      const I18N = {
        ja: {
          usage: '使用状況',
          collapse: '折り畳む',
          expand: 'クリックで展開',
          weekly: '週制限',
          weeklyShort: '週制限',
          fiveHour: '5時間制限',
          formatPct: (pct) => '<span style="font-size:10px; font-weight:400; color:#ffffff; margin-right:2px;">残り</span><span style="font-size:13px; font-weight:600; color:#ffffff;">' + pct + '</span><span style="font-size:11px; font-weight:600; color:#ffffff;">%</span>',
          formatResetDays: (d, h, dateObj) => {
            const m = String(dateObj.getMonth() + 1);
            const dt = String(dateObj.getDate());
            const day = JA_DAYS[dateObj.getDay()];
            const hh = String(dateObj.getHours()).padStart(2, '0');
            const mm = String(dateObj.getMinutes()).padStart(2, '0');
            return 'あと' + d + '日' + h + '時間 (' + m + '/' + dt + '(' + day + ') ' + hh + ':' + mm + ')';
          },
          formatResetHours: (h, m, dateObj) => {
            const hh = String(dateObj.getHours()).padStart(2, '0');
            const mm = String(dateObj.getMinutes()).padStart(2, '0');
            return 'あと' + h + '時間' + m + '分 (' + hh + ':' + mm + ')';
          },
          syncing: '使用状況同期中...',
          tooltip: 'クリックで使用状況を再取得'
        },
        en: {
          usage: 'Usage',
          collapse: 'Collapse',
          expand: 'Click to expand',
          weekly: 'Weekly limit',
          weeklyShort: 'Weekly',
          fiveHour: '5h limit',
          formatPct: (pct) => '<span style="font-size:13px; font-weight:600; color:#ffffff;">' + pct + '</span><span style="font-size:11px; font-weight:600; color:#ffffff;">%</span><span style="font-size:10px; font-weight:400; color:#ffffff; margin-left:2px;">left</span>',
          formatResetDays: (d, h, dateObj) => {
            const mon = EN_MONTHS[dateObj.getMonth()];
            const dt = String(dateObj.getDate());
            const day = EN_DAYS[dateObj.getDay()];
            const hh = String(dateObj.getHours()).padStart(2, '0');
            const mm = String(dateObj.getMinutes()).padStart(2, '0');
            return 'Resets in ' + d + 'd ' + h + 'h (' + day + ', ' + mon + ' ' + dt + ' ' + hh + ':' + mm + ')';
          },
          formatResetHours: (h, m, dateObj) => {
            const hh = String(dateObj.getHours()).padStart(2, '0');
            const mm = String(dateObj.getMinutes()).padStart(2, '0');
            return 'Resets in ' + h + 'h ' + m + 'm (' + hh + ':' + mm + ')';
          },
          syncing: 'Syncing quota...',
          tooltip: 'Click to refresh quota'
        }
      };

      function getLocale() {
        if (window.__AG_QUOTA_HUD_LANG__ === 'en') return 'en';
        if (window.__AG_QUOTA_HUD_LANG__ === 'ja') return 'ja';

        const buttons = document.querySelectorAll('button');
        for (const btn of buttons) {
          if ((btn.textContent || '').includes('設定')) return 'ja';
        }
        if (navigator.language && navigator.language.toLowerCase().startsWith('ja')) {
          return 'ja';
        }
        return 'en';
      }

      async function fetchQuota(options) {
        if (isDestroyed) return null;
        const opts = options || {};
        const now = Date.now();
        if (!opts.manual && (now - lastFetchAt) < FETCH_COOLDOWN_MS) {
          return cachedData;
        }
        try {
          const csrf = window.__APP_CONFIG__?.csrfToken;
          if (!csrf) return null;

          const useForce = opts.forceRefresh !== false && now >= forceBackoffUntil;
          lastFetchAt = now;

          const resp = await (origFetchRef || window.fetch).call(window, '/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Connect-Protocol-Version': '1',
              'X-Codeium-Csrf-Token': csrf
            },
            body: JSON.stringify(useForce ? { forceRefresh: true } : {})
          });
          if (!resp.ok) {
            if (useForce && (resp.status === 429 || resp.status >= 500)) {
              forceBackoffUntil = Date.now() + ERROR_BACKOFF_MS;
            }
            return null;
          }
          const data = await resp.json();
          const groups = data.response?.groups || data.groups || [];
          if (Array.isArray(groups) && groups.length > 0) {
            cachedData = groups;
            window.__AG_QUOTA_CACHE__ = groups;
            renderHUD();
          }
          return groups;
        } catch (e) {
          return null;
        }
      }

      function clearPostResponseTimers() {
        for (let i = 0; i < postResponseTimers.length; i++) {
          clearTimeout(postResponseTimers[i]);
        }
        postResponseTimers = [];
      }

      function schedulePostResponseRefresh() {
        if (isDestroyed) return;
        clearPostResponseTimers();
        for (let i = 0; i < AUTO_REFRESH_DELAYS_MS.length; i++) {
          const isLast = i === AUTO_REFRESH_DELAYS_MS.length - 1;
          const tid = setTimeout(() => {
            if (isDestroyed) return;
            fetchQuota({ forceRefresh: true });
            if (isLast) {
              turnActiveUntil = 0;
            }
          }, AUTO_REFRESH_DELAYS_MS[i]);
          postResponseTimers.push(tid);
        }
      }

      function markTurnActive() {
        if (isDestroyed) return;
        turnActiveUntil = Date.now() + TURN_ACTIVE_TTL_MS;
        schedulePostResponseRefresh();
      }

      function formatReset(rt, t) {
        if (!rt) return '';
        try {
          const targetDate = new Date(rt);
          const diff = targetDate.getTime() - Date.now();
          if (diff <= 0) return '';

          const totalH = Math.floor(diff / 3600000);
          const remM = Math.floor((diff % 3600000) / 60000);

          if (totalH >= 24) {
            const days = Math.floor(totalH / 24);
            const remH = totalH % 24;
            return t.formatResetDays(days, remH, targetDate);
          }
          return t.formatResetHours(totalH, remM, targetDate);
        } catch (e) {
          return '';
        }
      }

      function getBarColor(pct) {
        if (pct > 50) return '#4ade80';
        if (pct > 20) return '#facc15';
        return '#f97316';
      }

      function getTimePct(rt, isFiveHour) {
        if (!rt) return null;
        try {
          const targetDate = new Date(rt);
          const diff = targetDate.getTime() - Date.now();
          if (diff <= 0) return 0;
          const totalMs = isFiveHour ? 5 * 3600000 : 7 * 24 * 3600000;
          return Math.max(0, Math.min(100, (diff / totalMs) * 100));
        } catch (e) {
          return null;
        }
      }

      function buildBarHtml(clampedPct, timePct, segments, showMarker, widthCss) {
        const consumedPct = 100 - clampedPct;
        const color = getBarColor(clampedPct);
        const segSize = 100 / segments;
        const gapPx = segments > 1 ? 1 : 0;
        const w = widthCss || '90px';

        let barHtml = '<div style="position:relative; width:' + w + '; height:6px; display:flex; align-items:center; gap:' + gapPx + 'px; flex-shrink:0;">';

        for (let s = 0; s < segments; s++) {
          const segEnd = (s + 1) * segSize;
          const localFill = Math.max(0, Math.min(100, ((segEnd - consumedPct) / segSize) * 100));
          barHtml += '<div style="flex:1; height:100%; background:rgba(255,255,255,0.12); border-radius:2px; overflow:hidden; position:relative;">';
          if (localFill > 0) {
            barHtml += '<div style="width:' + localFill.toFixed(2) + '%; height:100%; margin-left:auto; background:' + color + '; border-radius:1px;"></div>';
          }
          barHtml += '</div>';
        }

        if (showMarker && typeof timePct === 'number' && timePct > 0 && timePct < 100) {
          const elapsedPct = 100 - timePct;
          const pos = (elapsedPct / 100) * segments;
          const idx = Math.min(segments - 1, Math.floor(pos));
          const totalGap = (segments - 1) * gapPx;
          const leftCss = 'calc(' + (elapsedPct / 100).toFixed(4) + ' * (100% - ' + totalGap + 'px) + ' + (idx * gapPx) + 'px - 0.5px)';
          barHtml += '<div style="position:absolute; left:' + leftCss + '; top:-2px; bottom:-2px; width:1px; background:#ffffff; border-radius:0.5px; box-shadow:0 0 2px rgba(0,0,0,0.9); pointer-events:none; z-index:2;"></div>';
        }

        barHtml += '</div>';
        return barHtml;
      }

      function resolveVerticalPlacement(btn) {
        if (!btn || !btn.parentElement) return null;
        let target = btn;
        let container = btn.parentElement;
        let depth = 0;
        while (container && container.parentElement && depth < 5) {
          const cs = window.getComputedStyle(container);
          const isHorizontalFlex =
            (cs.display === 'flex' || cs.display === 'inline-flex') &&
            (cs.flexDirection === 'row' || cs.flexDirection === 'row-reverse');
          if (isHorizontalFlex) {
            target = container;
            container = container.parentElement;
            depth++;
          } else {
            break;
          }
        }
        return container ? { container, button: target } : null;
      }

      function findTargetPlacement() {
        const directBtn = document.querySelector('[data-testid="settings-button"]');
        if (directBtn && directBtn.parentElement) {
          return resolveVerticalPlacement(directBtn);
        }
        const buttons = document.querySelectorAll('button');
        for (const btn of buttons) {
          const txt = (btn.textContent || '').trim();
          if (txt.includes('設定') || txt.includes('Settings')) {
            if (btn.parentElement) {
              const rect = btn.getBoundingClientRect();
              if (rect.width > 20 && rect.left < 320 && rect.bottom > window.innerHeight - 160) {
                return resolveVerticalPlacement(btn);
              }
            }
          }
        }
        return null;
      }

      function formatGroupName(rawName) {
        let gName = rawName || '';
        if (gName.includes('Gemini Models') || gName.includes('Gemini モデル')) gName = 'Gemini';
        if (gName.includes('Claude and GPT') || gName.includes('Claude および GPT')) gName = 'Claude / GPT';
        return gName;
      }

      function getCollapsedPrimaryBucket(groups) {
        if (!Array.isArray(groups) || groups.length === 0) return null;
        let targetGroup = groups.find((g) => {
          const n = (g && g.displayName) ? String(g.displayName) : '';
          return n.includes('Gemini');
        }) || groups[0];
        const buckets = (targetGroup && Array.isArray(targetGroup.buckets)) ? targetGroup.buckets : [];
        if (buckets.length === 0) return null;
        const weeklyBucket = buckets.find((b) => {
          const rawLower = ((b.displayName || '') + ' ' + (b.window || '')).toLowerCase();
          return rawLower.includes('weekly');
        }) || buckets[0];
        return weeklyBucket || null;
      }

      function buildCollapsedTooltip(groups, t) {
        const lines = [t.expand];
        if (!Array.isArray(groups) || groups.length === 0) return lines.join('\\n');
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          const gName = formatGroupName(g.displayName);
          for (const b of (g.buckets || [])) {
            let bLabel = b.displayName || '';
            const rawLower = (bLabel + ' ' + (b.window || '')).toLowerCase();
            if (rawLower.includes('weekly')) {
              bLabel = t.weekly;
            } else if (rawLower.includes('5h') || rawLower.includes('five')) {
              bLabel = t.fiveHour;
            }
            const rawPct = (typeof b.remainingFraction === 'number' ? b.remainingFraction : 0) * 100;
            const pctStr = formatPctValue(rawPct);
            const isFull = rawPct >= 99.95;
            const rStr = !isFull ? formatReset(b.resetTime, t) : '';
            lines.push((gName ? gName + ' ' : '') + bLabel + ': ' + pctStr + '%' + (rStr ? ' (' + rStr + ')' : ''));
          }
        }
        return lines.join('\\n');
      }

      function toggleCollapse() {
        isCollapsed = !isCollapsed;
        try {
          localStorage.setItem(STORAGE_KEY_COLLAPSED, isCollapsed ? 'true' : 'false');
        } catch (e) {}
        renderHUD();
      }

      function renderHUD() {
        if (isDestroyed) return;
        const placement = findTargetPlacement();
        if (!placement) return;
        const { container, button } = placement;

        const lang = getLocale();
        const t = I18N[lang] || I18N.en;

        let hud = document.getElementById(HUD_ID);
        if (!hud) {
          hud = document.createElement('div');
          hud.id = HUD_ID;
          container.insertBefore(hud, button);
        } else if (hud.parentElement !== container || hud.nextSibling !== button) {
          container.insertBefore(hud, button);
        }

        const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');

        if (isCollapsed) {
          hud.style.cssText = [
            'width: 100%',
            'flex-shrink: 0',
            'box-sizing: border-box',
            'padding: 6px 8px',
            'margin-top: -4px',
            'margin-bottom: 2px',
            'background: transparent',
            'border: none',
            'border-radius: 6px',
            'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            'color: #e5e7eb',
            'user-select: text',
            'cursor: pointer',
            'box-shadow: none',
            'transition: background-color 0.15s ease'
          ].join(';');

          hud.onmouseenter = () => { hud.style.backgroundColor = 'rgba(255, 255, 255, 0.06)'; };
          hud.onmouseleave = () => { hud.style.backgroundColor = 'transparent'; };

          hud.title = buildCollapsedTooltip(cachedData, t);
          hud.onclick = () => toggleCollapse();

          const primaryBucket = getCollapsedPrimaryBucket(cachedData);
          let html = '';
          if (!primaryBucket) {
            html += '<div style="display:flex; justify-content:space-between; align-items:center; width:100%;">';
            html += '  <div style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:400; color:#9ca3af;">';
            html +=      METER_SVG;
            html += '    <span>' + t.syncing + '</span>';
            html += '  </div>';
            html += '  <div style="display:flex; align-items:center; justify-content:center; width:18px; height:18px;">';
            html +=      CHEVRON_RIGHT_SVG;
            html += '  </div>';
            html += '</div>';
          } else {
            const rawLower = ((primaryBucket.displayName || '') + ' ' + (primaryBucket.window || '')).toLowerCase();
            const isFiveHour = rawLower.includes('5h') || rawLower.includes('five');
            const rawPct = (typeof primaryBucket.remainingFraction === 'number' ? primaryBucket.remainingFraction : 0) * 100;
            const pctStr = formatPctValue(rawPct);
            const clampedPct = Math.max(0, Math.min(100, rawPct));
            const isFull = rawPct >= 99.95;
            const rStr = !isFull ? formatReset(primaryBucket.resetTime, t) : '';
            const timePct = !isFull ? getTimePct(primaryBucket.resetTime, isFiveHour) : null;
            const segments = isFiveHour ? 1 : 7;
            const barHtml = buildBarHtml(clampedPct, timePct, segments, !isFull, '100%');

            html += '<div style="display:flex; flex-direction:column; width:100%;">';
            html += '  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; width:100%; line-height:18px;">';
            html += '    <span style="font-size:12px; color:#9ca3af; white-space:nowrap; flex-shrink:0;">' + t.weeklyShort + '</span>';
            html += '    <div style="flex:1; min-width:48px;">' + barHtml + '</div>';
            html += '    <div style="display:flex; align-items:center; gap:2px; flex-shrink:0;">';
            html += '      <span style="font-size:12px; font-weight:600; color:#ffffff; font-variant-numeric:tabular-nums; white-space:nowrap;">' + pctStr + '%</span>';
            html += '      <div style="display:flex; align-items:center; justify-content:center; width:14px; height:14px; flex-shrink:0;">' + CHEVRON_RIGHT_SVG + '</div>';
            html += '    </div>';
            html += '  </div>';
            if (rStr) {
              html += '  <div style="font-size:11px; color:#6b7280; line-height:13px; text-align:right; padding-right:16px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + rStr + '</div>';
            }
            html += '</div>';
          }

          desc.set.call(hud, html);
          return;
        }

        hud.style.cssText = [
          'width: 100%',
          'box-sizing: border-box',
          'padding: 4px 12px',
          'margin-top: -12px',
          'margin-bottom: 2px',
          'background-color: #121215',
          'border: 1px solid rgba(255, 255, 255, 0.08)',
          'border-radius: 8px',
          'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          'color: #e5e7eb',
          'user-select: text',
          'cursor: pointer',
          'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25)',
          'transition: border-color 0.15s ease'
        ].join(';');

        hud.onmouseenter = () => { hud.style.borderColor = 'rgba(255, 255, 255, 0.2)'; };
        hud.onmouseleave = () => { hud.style.borderColor = 'rgba(255, 255, 255, 0.08)'; };

        hud.title = t.tooltip;
        hud.onclick = () => fetchQuota({ manual: true, forceRefresh: true });

        if (!cachedData || cachedData.length === 0) {
          desc.set.call(hud, '<div style="font-size:12px; color:#6b7280; text-align:center; padding:2px 0;">' + t.syncing + '</div>');
          return;
        }

        let html = '';

        for (let i = 0; i < cachedData.length; i++) {
          const g = cachedData[i];
          const gName = formatGroupName(g.displayName);

          const marginTop = i === 0 ? '0px' : '2px';
          html += '<div style="margin-top:' + marginTop + ';">';

          if (i === 0) {
            html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0px;">';
            html += '  <div style="font-size:13px; font-weight:600; color:#ffffff; line-height:16px;">' + gName + '</div>';
            html += '  <button id="ag-quota-hud-toggle-btn" style="background:none; border:none; padding:2px; cursor:pointer; display:flex; align-items:center; justify-content:center; border-radius:4px; transition:background-color 0.15s;" title="' + t.collapse + '">';
            html +=      CHEVRON_DOWN_SVG;
            html += '  </button>';
            html += '</div>';
          } else {
            html += '<div style="font-size:13px; font-weight:600; color:#ffffff; margin-bottom:0px; line-height:16px;">' + gName + '</div>';
          }

          for (const b of (g.buckets || [])) {
            let bLabel = b.displayName || '';
            const rawLower = (bLabel + ' ' + (b.window || '')).toLowerCase();
            let isFiveHour = false;
            if (rawLower.includes('weekly')) {
              bLabel = t.weekly;
            } else if (rawLower.includes('5h') || rawLower.includes('five')) {
              bLabel = t.fiveHour;
              isFiveHour = true;
            }

            const rawPct = (typeof b.remainingFraction === 'number' ? b.remainingFraction : 0) * 100;
            const pctStr = formatPctValue(rawPct);
            const clampedPct = Math.max(0, Math.min(100, rawPct));
            const isFull = rawPct >= 99.95;
            const rStr = !isFull ? formatReset(b.resetTime, t) : '';
            const timePct = !isFull ? getTimePct(b.resetTime, isFiveHour) : null;
            const segments = isFiveHour ? 1 : 7;
            const barHtml = buildBarHtml(clampedPct, timePct, segments, !isFull);

            html += '<div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0px;">';
            html += '  <div style="font-size:12px; color:#9ca3af; line-height:18px; white-space:nowrap;">' + bLabel + '</div>';
            html += '  <div style="display:flex; flex-direction:column; align-items:flex-end;">';
            html += '    <div style="display:flex; align-items:center; gap:2px; line-height:18px;">';
            html +=        barHtml;
            html += '      <div style="display:flex; align-items:baseline; justify-content:flex-end; min-width:56px; white-space:nowrap; line-height:18px;">' + t.formatPct(pctStr) + '</div>';
            html += '    </div>';
            if (rStr) {
              html += '    <div style="font-size:11px; color:#6b7280; margin-top:0px; line-height:13px;">' + rStr + '</div>';
            }
            html += '  </div>';
            html += '</div>';
          }
          html += '</div>';
        }

        desc.set.call(hud, html);

        const toggleBtn = hud.querySelector('#ag-quota-hud-toggle-btn');
        if (toggleBtn) {
          toggleBtn.onclick = (e) => {
            e.stopPropagation();
            toggleCollapse();
          };
          toggleBtn.onmouseenter = () => { toggleBtn.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'; };
          toggleBtn.onmouseleave = () => { toggleBtn.style.backgroundColor = 'transparent'; };
        }
      }

      window.__AG_QUOTA_HUD_RENDER__ = renderHUD;

      let observerTimer = null;
      const schedulePlacementCheck = () => {
        if (isDestroyed || observerTimer) return;
        observerTimer = setTimeout(() => {
          observerTimer = null;
          if (isDestroyed) return;
          const placement = findTargetPlacement();
          if (placement) {
            const hud = document.getElementById(HUD_ID);
            if (!hud || hud.parentElement !== placement.container || hud.nextSibling !== placement.button) {
              renderHUD();
            }
          }
        }, 150);
      };

      const observer = new MutationObserver((mutations) => {
        if (isDestroyed) return;
        const hud = document.getElementById(HUD_ID);
        if (hud && mutations.every((m) => hud.contains(m.target))) return;
        schedulePlacementCheck();
        if (turnActiveUntil > Date.now()) {
          const ctxPanel = document.getElementById('ag-context-panel-root');
          const ctxBar = document.getElementById('ag-context-bar-root');
          const hasAppMutation = mutations.some((m) => {
            const t = m.target;
            if (!t) return false;
            if (hud && hud.contains(t)) return false;
            if (ctxPanel && ctxPanel.contains(t)) return false;
            if (ctxBar && ctxBar.contains(t)) return false;
            return true;
          });
          if (hasAppMutation) {
            schedulePostResponseRefresh();
          }
        }
      });

      if (typeof window.fetch === 'function') {
        origFetchRef = window.fetch;
        wrappedFetchRef = function (input, init) {
          try {
            const url = typeof input === 'string' ? input : (input && input.url ? String(input.url) : '');
            if (url && TURN_TRIGGER_RE.test(url)) {
              markTurnActive();
            }
          } catch (e) {}
          return origFetchRef.apply(this, arguments);
        };
        window.fetch = wrappedFetchRef;
      }

      renderHUD();
      observer.observe(document.body, { childList: true, subtree: true });

      let attempts = 0;
      const poll = async () => {
        if (isDestroyed) return;
        attempts++;
        if (window.__APP_CONFIG__?.csrfToken) {
          const ok = await fetchQuota({ manual: true, forceRefresh: true });
          if (ok) return;
        }
        if (attempts < 120) {
          setTimeout(poll, 250);
        }
      };
      poll();

      const timerId = setInterval(() => fetchQuota({ forceRefresh: true }), 120000);
      const clockTimerId = setInterval(() => {
        if (!isDestroyed && cachedData) {
          renderHUD();
        }
      }, 60000);

      window.__AG_QUOTA_HUD_CLEANUP__ = () => {
        isDestroyed = true;
        clearPostResponseTimers();
        observer.disconnect();
        clearInterval(timerId);
        clearInterval(clockTimerId);
        if (wrappedFetchRef && window.fetch === wrappedFetchRef && origFetchRef) {
          window.fetch = origFetchRef;
        }
      };
    })();
  `;

  function inject() {
    const parent = document.head || document.documentElement || document.body;
    if (parent) {
      parent.appendChild(script);
    } else {
      setTimeout(inject, 10);
    }
  }
  inject();
})();
// ==/Antigravity Quota HUD Mod==
