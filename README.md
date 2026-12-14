# ReFlux

Small Tampermonkey enhancements for [ReactFlux](https://github.com/electh/ReactFlux), a Miniflux reader.

## Install

Install [Tampermonkey](https://www.tampermonkey.net/), then open a link and confirm the installation:

- [Mark selected categories as read](https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-multiselect-categories.user.js) — select categories in the sidebar and mark their unread articles as read after confirmation.
- [Mark all as read](https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-mark-all-read.user.js) — activate ReactFlux's mark-as-read control with Shift+A.
- [Dismiss stale articles](https://raw.githubusercontent.com/tuxfre/reflux/main/reactflux-dismiss-stale.user.js) — use Shift+D to mark older articles as read in the current view.

Tampermonkey can check for updates automatically when update checks are enabled. The scripts run on `reactflux.pages.dev` and `electh.github.io/ReactFlux`. ReactFlux interface changes may require script updates.

## Notes

The category script marks all unread articles in selected categories, including hidden feeds. It uses the Miniflux credentials already stored by ReactFlux and invokes ReactFlux's refresh action after success. If the refresh button cannot be found, press R to refresh the view. Failures are logged to the browser console; on failure the selection remains. Retrying can also mark newly arrived articles as read.

The stale-article script processes at most 1,000 entries at a time. If the current view is not a recognized feed or category, it applies to all unread articles older than the chosen threshold. It requires API-token authentication and may return silently on errors.

The scripts that call Miniflux use the server and credentials stored by ReactFlux. Treat userscripts as trusted code, and review updates before installing them.

## Tests

Run `node test-multiselect.cjs` to check the category script's API success and partial-failure behavior.
