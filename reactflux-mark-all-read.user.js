// ==UserScript==
// @name         ReactFlux - Native Mark All as Read (Shift+A)
// @namespace    http://tampermonkey.net/
// @version      1.8.0
// @homepageURL  https://github.com/tuxfre/reflux
// @updateURL    https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-mark-all-read.user.js
// @downloadURL  https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-mark-all-read.user.js
// @description  Restores Feedly muscle memory (Shift+A) to mark all read via ReactFlux UI
// @match        https://reactflux.pages.dev/*
// @match        https://electh.github.io/ReactFlux/*
// @run-at       document-end
// @sandbox      DOM
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    window.addEventListener('keydown', function(e) {
        // Enforce safe triggers: Ignore if user is writing out text or searches
        if (e.shiftKey && e.key === 'A' &&
            document.activeElement.tagName !== 'INPUT' &&
            document.activeElement.tagName !== 'TEXTAREA' &&
            !document.activeElement.isContentEditable) {

            e.preventDefault();
            e.stopPropagation();

            // Direct target using the explicit structural DOM path from your element inspection
            const markAllBtn = document.querySelector('button.arco-btn-icon-only:has(svg.arco-icon-check)') ||
                               document.querySelector('button.arco-btn:has(svg.arco-icon-check)');

            if (markAllBtn) {
                // Instantiates a native, deep-bubbling Chrome MouseEvent
                // This ensures React 18+ Fiber trees catch the trigger cleanly.
                const simulatedClick = new MouseEvent('click', {
                    view: window,
                    bubbles: true,
                    cancelable: true
                });

                markAllBtn.dispatchEvent(simulatedClick);
                console.log("[UserScript] Shift+A successfully dispatched to ReactFlux button.");
            } else {
                console.warn("[UserScript] Shift+A pressed, but 'arco-icon-check' button wasn't detected on screen.");
            }
        }
    }, true); // Captured phase overrides native app blockades
})();
