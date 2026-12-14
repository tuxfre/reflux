// ==UserScript==
// @name         ReactFlux - Mark Selected Categories as Read
// @namespace    http://tampermonkey.net/
// @version      1.0.3
// @homepageURL  https://github.com/tuxfre/reflux
// @updateURL    https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-multiselect-categories.user.js
// @downloadURL  https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-multiselect-categories.user.js
// @description  Select categories in the sidebar and mark their unread articles as read.
// @match        https://reactflux.pages.dev/*
// @match        https://electh.github.io/ReactFlux/*
// @run-at       document-end
// @sandbox      DOM
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const selected = new Map();
    const prefix = '[ReactFlux category selection]';
    let working = false;
    let scheduled = false;

    const style = document.createElement('style');
    style.textContent = `
        .rf-select-header { position: relative; padding-left: 52px !important; }
        .arco-collapse-item .rf-select-header > .arco-collapse-item-icon-hover { left: 33px !important; }
        .rf-select-checkbox {
            position: absolute; left: 10px; top: 50%; transform: translateY(-50%);
            width: 14px; height: 14px; margin: 0; z-index: 2;
            accent-color: rgb(var(--primary-6, 22, 93, 255)); cursor: pointer;
        }
        .rf-select-action { color: var(--color-text-2); cursor: pointer; }
        .rf-select-action:disabled { opacity: .35; cursor: default; }
        .rf-select-dialog {
            border: 1px solid var(--color-border-2, #4a4a4a); border-radius: 6px;
            background: var(--color-bg-popup, #2e2e30); color: var(--color-text-1, #f2f3f5);
            padding: 22px; max-width: min(420px, 85vw); font: 14px sans-serif;
            box-shadow: 0 4px 16px #0006;
        }
        .rf-select-dialog::backdrop { background: #0008; }
        .rf-select-dialog h2 { font-size: 16px; margin: 0 0 12px; }
        .rf-select-dialog ul { max-height: 40vh; overflow: auto; padding-left: 22px; }
        .rf-select-dialog footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
        .rf-select-dialog button { border: 0; border-radius: 4px; padding: 8px 14px; cursor: pointer; }
        .rf-select-confirm { background: #3b82f6; color: white; }
    `;
    document.head.appendChild(style);

    function updateControls() {
        document.querySelectorAll('.rf-select-checkbox').forEach((box) => {
            box.checked = selected.has(box.dataset.categoryId);
            box.disabled = working;
        });
        document.querySelectorAll('.rf-select-action').forEach((button) => {
            button.disabled = working || selected.size === 0;
            button.title = `Mark selected categories as read (${selected.size})`;
        });
    }

    function installControls() {
        document.querySelectorAll('.sidebar-container [data-category-edit-id]').forEach((title) => {
            const id = title.dataset.categoryEditId;
            const header = title.closest('.arco-collapse-item-header');
            if (!header || !/^\d+$/.test(id) || header.querySelector('.rf-select-checkbox')) return;
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.className = 'rf-select-checkbox';
            box.dataset.categoryId = id;
            box.setAttribute('aria-label', `Select category ${title.textContent.trim()}`);
            // Prevent the parent collapse/navigation handlers from seeing checkbox events.
            ['click', 'mousedown', 'pointerdown', 'keydown'].forEach((name) =>
                box.addEventListener(name, (event) => event.stopPropagation()));
            box.addEventListener('change', () => {
                if (box.checked) {
                    const name = title.firstElementChild?.innerText.trim() || `Category ${id}`;
                    selected.set(id, name);
                } else {
                    selected.delete(id);
                }
                updateControls();
            });
            header.classList.add('rf-select-header');
            header.prepend(box);
        });

        document.querySelectorAll('.sidebar-container').forEach((sidebar) => {
            const add = sidebar.querySelector('button[aria-haspopup="dialog"].sidebar-section-action');
            if (!add || add.parentElement.querySelector('.rf-select-action')) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'arco-btn arco-btn-text arco-btn-shape-circle arco-btn-size-small arco-btn-icon-only sidebar-section-action rf-select-action';
            button.style.cssText = 'margin-top:1em;margin-bottom:.5em';
            button.setAttribute('aria-label', 'Mark selected categories as read');
            button.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12l5 5L19 7"/></svg>';
            button.addEventListener('click', showConfirmation);
            add.insertAdjacentElement('afterend', button);
        });
        updateControls();
    }

    function showConfirmation() {
        if (working || selected.size === 0 || document.querySelector('.rf-select-dialog')) return;
        const categories = Array.from(selected, ([id, name]) => ({ id, name }));
        const dialog = document.createElement('dialog');
        dialog.className = 'rf-select-dialog';
        dialog.setAttribute('aria-labelledby', 'rf-select-dialog-title');
        dialog.innerHTML = '<h2 id="rf-select-dialog-title">Mark categories as read?</h2><p>All unread articles in these categories will be marked as read, including hidden feeds.</p><ul></ul><footer><button type="button" class="rf-select-cancel">Cancel</button><button type="button" class="rf-select-confirm">Mark as read</button></footer>';
        const list = dialog.querySelector('ul');
        categories.forEach(({ name }) => {
            const item = document.createElement('li');
            item.textContent = name;
            list.appendChild(item);
        });
        document.body.appendChild(dialog);
        const close = () => { dialog.close(); dialog.remove(); };
        dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
        dialog.addEventListener('keydown', (event) => {
            event.stopPropagation();
            if (event.key === 'Enter' && event.target !== dialog.querySelector('.rf-select-cancel')) {
                event.preventDefault();
                close();
                void markCategories(categories);
            }
        }, true);
        dialog.querySelector('.rf-select-cancel').addEventListener('click', close);
        dialog.querySelector('.rf-select-confirm').addEventListener('click', () => {
            close();
            void markCategories(categories);
        });
        dialog.showModal();
        dialog.querySelector('.rf-select-confirm').focus();
    }

    async function markCategories(categories) {
        working = true;
        updateControls();
        try {
            const auth = JSON.parse(localStorage.getItem('auth') || 'null');
            if (!auth?.server || (!auth.token && !(auth.username && auth.password))) {
                throw new Error('ReactFlux authentication is unavailable.');
            }
            const server = auth.server.replace(/\/+$/, '');
            const headers = auth.token
                ? { 'X-Auth-Token': auth.token }
                : { Authorization: `Basic ${btoa(`${auth.username}:${auth.password}`)}` };
            const failures = [];
            for (const category of categories) {
                try {
                    const response = await fetch(`${server}/v1/categories/${category.id}/mark-all-as-read`, {
                        method: 'PUT', headers,
                    });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                } catch (error) {
                    failures.push(category);
                    console.error(`${prefix} Failed to mark category "${category.name}" (id ${category.id}) as read:`, error);
                }
            }
            if (failures.length) {
                console.error(`${prefix} ${failures.length} categor${failures.length === 1 ? 'y' : 'ies'} failed; selection retained. Refresh manually to update counts.`);
            } else {
                selected.clear();
                // Use the same ReactFlux action as its refresh hotkey, without reloading the page.
                const refresh = Array.from(document.querySelectorAll('button:has(svg.arco-icon-refresh)'))
                    .find((button) => !button.closest('.sidebar-container') && !button.disabled);
                if (refresh) refresh.click();
                else console.warn(`${prefix} ReactFlux refresh button not found; press R to refresh the view.`);
            }
        } catch (error) {
            console.error(`${prefix} Could not mark selected categories as read:`, error);
        } finally {
            working = false;
            updateControls();
        }
    }

    function scheduleInstall() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; installControls(); });
    }
    new MutationObserver(scheduleInstall).observe(document.body, { childList: true, subtree: true });
    installControls();
})();
