## Summary

<!-- What does this change do, and why? Link any related issue: "Closes #123". -->

## Type of change

- [ ] Bug fix (non-breaking change that fixes an issue)
- [ ] New feature (non-breaking change that adds functionality)
- [ ] Breaking change (attribute, property, event name or event payload changed)
- [ ] Documentation
- [ ] Internal / refactor / tooling

## Which packages does this touch?

- [ ] `@matiq/core`
- [ ] `@matiq/react`
- [ ] `@matiq/vue`
- [ ] Demo (`apps/demo`)
- [ ] Docs / tooling

## Architecture check

Matiq implements behavior exactly once, in `@matiq/core`. The React and Vue
packages are translation layers only.

- [ ] Any new interaction logic, keyboard handling, ARIA wiring or animation
      lives in `@matiq/core`, not in a wrapper.

## Accessibility

- [ ] Fully operable by keyboard, with a visible focus indicator
- [ ] Follows the relevant [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/) pattern
- [ ] Focus is trapped in overlays and restored to the trigger on close
- [ ] Respects `prefers-reduced-motion`
- [ ] Color is not the only carrier of meaning
- [ ] Not applicable to this change

<!-- Which keyboard interactions did you verify by hand? -->

## Verification

```bash
npm run verify   # build, typecheck, tests
npm run smoke    # if rendering, focus or keyboard behavior changed
```

- [ ] `npm run build` passes
- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] `npm run smoke` passes (or is not relevant to this change)
- [ ] New behavior is covered by a test; bug fixes include a regression test

## Documentation

- [ ] `docs/` and the README API tables are updated for any public API change
- [ ] A `CHANGELOG.md` entry was added under `Unreleased`
- [ ] No documentation change is needed

## Notes for reviewers

<!-- Anything you want a reviewer to look at closely, trade-offs you weighed,
     or things you deliberately left out of scope. -->
