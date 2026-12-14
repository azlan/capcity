# Agent Notes

## Browser testing

- **Close older test tabs when opening a new one.** Each CapCity tab runs its own rAF loop and periodic autosaves, so accumulating tabs wastes CPU and tabs on the same origin clobber each other's `localStorage` save.
- Keep at most one CapCity test tab open at a time: before/after opening a new test tab, close the previous CapCity tabs (e.g. via `tools.browser.tabs.close`).
