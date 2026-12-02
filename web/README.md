# Recon web

The single-screen Recon console. See the [project README](../README.md) for the
demo, architecture, setup, and rationale.

```bash
npm run dev     # from the repo root, with the API on :4317
```

The UI proxies `/api` to `http://localhost:4317`. BeUI registry components live in
`src/components`; the Recon-specific panels are in `src/components/recon`.
