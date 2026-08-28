# Security Policy

## Supported Versions

Matiq is pre-1.0. Security fixes are applied to the latest released minor
version only; there are no long-term support branches yet.

| Version | Supported |
| ------- | --------- |
| 0.2.x   | ✅ |
| < 0.2   | ❌ |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues,
discussions, or pull requests.** A public report tells everyone about the
problem before there is a fix available.

Report vulnerabilities privately using **GitHub's private vulnerability
reporting**:

1. Go to the [Security tab](https://github.com/mattina-dev/matiq/security) of
   this repository.
2. Click **Report a vulnerability**.
3. Fill in the advisory form.

This creates a private draft advisory visible only to you and the maintainers.
If private reporting is not enabled or you cannot access it, use GitHub's
[Report abuse](https://github.com/contact/report-abuse) form and ask to be put
in touch with the maintainers of this repository — do not post details publicly.

### What to include

The more of this you can provide, the faster a fix can be produced:

- The type of issue (e.g. XSS, prototype pollution, unsafe HTML injection).
- The affected package (`@matiq/core`, `@matiq/react`, `@matiq/vue`) and version.
- The affected component or module, with file paths if you have them.
- Step-by-step reproduction instructions, ideally a minimal reproduction.
- Any proof-of-concept code.
- The impact: what an attacker could achieve.

### What to expect

- **Acknowledgement:** within 7 days of your report.
- **Assessment:** an initial assessment, including whether the report is
  accepted, within 14 days.
- **Fix and disclosure:** we aim to release a fix within 90 days of a confirmed
  report, coordinated with you. You will be credited in the advisory and the
  changelog unless you ask not to be.

Because this is a volunteer-maintained project, these are good-faith targets
rather than a contractual guarantee.

## Scope

Matiq is a browser-side UI component library with no server component, no
network calls of its own, and no runtime dependencies in `@matiq/core`. The
security surface that is **in scope** is primarily:

- Injection of untrusted data supplied through component attributes or
  properties (for example `label`, `caption`, `alt`, `src`, or chart data)
  resulting in script execution or DOM clobbering.
- Prototype pollution through the parsing of JSON-valued attributes.
- Focus-trap or overlay behavior that could be abused for clickjacking or UI
  redressing.
- Vulnerabilities in the build or release tooling that could affect published
  artifacts.

**Out of scope:**

- Vulnerabilities in an application that consumes Matiq but originate in that
  application's own code.
- Issues that require the attacker to already have the ability to execute
  arbitrary JavaScript on the page.
- Findings from automated scanners with no demonstrated exploit path.
- Missing hardening headers on demo pages or third-party sample media used by
  the demo.

## A note for consumers

Matiq renders the data you pass it. Treat component input the same way you would
treat any other data placed into the DOM: **sanitize untrusted user-supplied
values before passing them into component properties**, particularly URLs
(`src`, `poster`, `thumbnail`, `captions`), which should be validated against an
allowlist of schemes rather than accepted verbatim.
