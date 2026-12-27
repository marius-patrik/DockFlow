# Video slice 33 — Access Modules & Protocols (parity §36)

Contract: one catalogue of every VLC access module with honest
status (ready / partial / host / status-only), a classifier mapping
any URL or path to its module, and human error mapping with
retry / edit-URL / credentials actions. No new dependencies, no
profile special cases. Archive (zip/rar) and ISO image access are
classified and reported; extraction stays with the disc/open
pipelines. Capture (v4l2/dshow/avfoundation, screen, pulse/alsa/
wasapi) and discovery (upnp, bonjour/mDNS) report per-platform
status honestly — physical devices need host/Tauri.
