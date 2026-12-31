# Engineering conventions

Use two spaces, UTF-8, LF, single quotes and type-only imports for TypeScript types. React component files use PascalCase. Use camelCase for functions and variables. Make untrusted input pass a parser before it reaches the review logic.

## Boundaries

- Keep evidence calculations and parsing in src/core. Test them separately from rendering.
- Put reusable controls in src/components. Only the reviewer confirms links.
- Keep optional model code in src/ai. Search and manual selection must survive an unavailable model.
- Store fictional inputs in samples. Keep real CI reports outside version control.
- Use tests/unit for deterministic behaviour and tests/ui for end-to-end flows.
- Check npm.cmd run lint and npm.cmd run build before a local commit.
