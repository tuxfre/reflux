// ==UserScript==
// @name         ReactFlux - Native Styled Dismiss Stale Articles (Shift+D)
// @namespace    http://tampermonkey.net/
// @version      4.4.0
// @homepageURL  https://github.com/tuxfre/reflux
// @updateURL    https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-dismiss-stale.user.js
// @downloadURL  https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-dismiss-stale.user.js
// @description  Dismisses items older than X hours safely and triggers ReactFlux's native content refresh routine via properties sync
// @match        https://reactflux.pages.dev/*
// @match        https://electh.github.io/ReactFlux/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    console.log("[UserScript] ReactFlux Stale Dismiss Hook Enabled. Trigger: Shift+D");

    window.addEventListener('keydown', function(e) {
        if (e.shiftKey && e.key === 'D' &&
            document.activeElement.tagName !== 'INPUT' &&
            document.activeElement.tagName !== 'TEXTAREA' &&
            !document.activeElement.isContentEditable) {

            e.preventDefault();
            e.stopPropagation();

            if (document.getElementById('gcal-dismiss-dialog')) return;

            showDismissDialog();
        }
    }, true);

    function showDismissDialog() {
        const dialog = document.createElement('div');
        dialog.id = 'gcal-dismiss-dialog';

        dialog.style = `
            position: fixed;
            top: 25%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: #2e2e30;
            border-radius: 4px;
            box-shadow: 0px 4px 16px rgba(0, 0, 0, 0.4);
            padding: 20px;
            z-index: 10000;
            font-family: sans-serif;
            color: #f2f3f5;
            border: 1px solid #4a4a4a;
            display: flex;
            flex-direction: column;
            gap: 16px;
            width: 320px;
            box-sizing: border-box;
        `;

        dialog.innerHTML = `
            <div style="font-size: 15px; font-weight: 500; margin-bottom: 4px;">Dismiss items older than...</div>
            <div style="display: flex; align-items: center; gap: 8px;">
                <input type="text" id="dismiss-amount" value="24"
                    style="width: 75px; padding: 6px 8px; border: 1px solid #4a4a4a; border-radius: 4px; font-size: 14px; outline: none; text-align: center; background: #1e1e20; color: #ffffff;">
                <select id="dismiss-unit" style="flex-grow: 1; padding: 6px 8px; border: 1px solid #4a4a4a; border-radius: 4px; background: #1e1e20; color: #ffffff; font-size: 14px; outline: none; cursor: pointer;">
                    <option value="hours" selected>hours</option>
                    <option value="days">days</option>
                    <option value="weeks">weeks</option>
                </select>
            </div>
            <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px;">
                <button id="dismiss-cancel" style="background: transparent; border: none; padding: 8px 12px; color: #a0a0a0; font-size: 14px; font-weight: 500; cursor: pointer;">Cancel</button>
                <button id="dismiss-confirm" style="background: #3b82f6; border: none; padding: 8px 16px; color: #fff; font-size: 14px; font-weight: 500; border-radius: 4px; cursor: pointer; box-shadow: 0 1px 2px rgba(0,0,0,0.2);">Dismiss</button>
            </div>
        `;

        document.body.appendChild(dialog);

        const amountInput = document.getElementById('dismiss-amount');
        amountInput.focus();
        amountInput.setSelectionRange(amountInput.value.length, amountInput.value.length);

        document.getElementById('dismiss-cancel').addEventListener('click', closeDialog);
        document.getElementById('dismiss-confirm').addEventListener('click', processDismissal);

        dialog.addEventListener('keydown', function(e) {
            e.stopPropagation();
            if (e.key === 'Enter') processDismissal();
            if (e.key === 'Escape') closeDialog();
        }, true);
    }

    function closeDialog() {
        const dialog = document.getElementById('gcal-dismiss-dialog');
        if (dialog) dialog.remove();
    }

    // Modern unified store property execution interface
    function triggerCleanApplicationSync() {
        console.log("[UserScript] Synchronizing UI with application state layer...");
        try {
            const rootEl = document.getElementById('root');
            if (!rootEl) return window.location.reload();

            const reactKey = Object.keys(rootEl).find(key => key.startsWith('__reactContainer$') || key.startsWith('__reactFiber$'));
            if (!reactKey) return window.location.reload();

            let currentNode = rootEl[reactKey];
            let synced = false;

            // Cleanly climb up checking the state definitions wrapped inside node property maps
            while (currentNode && !synced) {
                const props = currentNode.memoizedProps || currentNode.pendingProps;

                if (props && typeof props === 'object') {
                    // Check if the component properties match the hook target signature we verified
                    const runSync = props.fetchArticleListWithRelatedData || props.fetchArticles || props.handleRefreshArticleList;
                    if (typeof runSync === 'function') {
                        runSync();
                        console.log("[UserScript] Native view container refreshed via store hook interface execution.");
                        synced = true;
                        break;
                    }
                }
                currentNode = currentNode.return;
            }

            // High-stability hardware fallback in case properties are obfuscated
            if (!synced) {
                const nativeBtn = document.querySelector('button.arco-btn-icon-only:has(svg.arco-icon-refresh)');
                if (nativeBtn) {
                    nativeBtn.click();
                } else {
                    window.location.reload();
                }
            }
        } catch (err) {
            console.error("[UserScript] Fallback executed due to hook tracking interruption:", err);
            window.location.reload();
        }
    }

    async function processDismissal() {
        const amount = parseFloat(document.getElementById('dismiss-amount').value);
        const unit = document.getElementById('dismiss-unit').value;

        if (isNaN(amount) || amount <= 0) return;

        let hoursMultiplier = 1;
        if (unit === 'days') hoursMultiplier = 24;
        if (unit === 'weeks') hoursMultiplier = 24 * 7;

        const totalHours = amount * hoursMultiplier;
        closeDialog();

        const authStr = localStorage.getItem('auth');
        if (!authStr) return;

        let serverUrl = "";
        let token = "";

        try {
            const authObj = JSON.parse(authStr);
            token = authObj.token;
            serverUrl = authObj.server;
        } catch (e) {
            return;
        }

        if (!token || !serverUrl) return;
        serverUrl = serverUrl.replace(/\/$/, "");

        const currentPath = window.location.hash || window.location.pathname;
        let filterParam = "";

        if (currentPath.includes('/category/')) {
            const catId = currentPath.split('/category/')[1]?.split('/')[0];
            if (catId) filterParam = `&category_id=${parseInt(catId)}`;
        } else if (currentPath.includes('/feed/')) {
            const feedId = currentPath.split('/feed/')[1]?.split('/')[0];
            if (feedId) filterParam = `&feed_id=${parseInt(feedId)}`;
        }

        const thresholdTimestamp = Math.floor((Date.now() - (totalHours * 60 * 60 * 1000)) / 1000);

        try {
            const fetchUrl = `${serverUrl}/v1/entries?status=unread&published_before=${thresholdTimestamp}${filterParam}&limit=1000`;
            const listResponse = await fetch(fetchUrl, {
                method: 'GET',
                headers: { 'X-Auth-Token': token }
            });

            if (!listResponse.ok) return;

            const data = await listResponse.json();
            const entryIds = data.entries ? data.entries.map(entry => entry.id) : [];

            if (entryIds.length === 0) return;

            const updateResponse = await fetch(`${serverUrl}/v1/entries`, {
                method: 'PUT',
                headers: {
                    'X-Auth-Token': token,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    entry_ids: entryIds,
                    status: "read"
                })
            });

            if (updateResponse.ok) {
                setTimeout(triggerCleanApplicationSync, 80);
            }
        } catch (err) {
            console.error("[UserScript] Operational failure handling status changes:", err);
        }
    }
})();
