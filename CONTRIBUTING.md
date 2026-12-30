# Contributing to Trailhead-Stats

We love your input! We want to make contributing to this project as easy and
transparent as possible, whether it's:

- Reporting a bug
- Discussing the current state of the code
- Submitting a fix
- Proposing new features
- Becoming a maintainer

## We Develop with GitHub

We use GitHub to host code, to track issues and feature requests, as well as
accept pull requests.

## We Use [GitHub Flow](https://guides.github.com/introduction/flow/index.html)

Pull requests are the best way to propose changes to the codebase. We actively
welcome your pull requests:

1. Fork the repository and create your branch from `main`.
1. If you've added code that should be tested, add tests.
1. If you've changed commands, update the documentation.
1. Run the [check](#set-up-and-check) and make sure it passes.
1. Issue that pull request!

## Set up and check

You need Node 24 and [pnpm](https://pnpm.io). Use `pnpm`, not `npm` or `yarn`.

```bash
pnpm install
bash scripts/agent/verify.sh
```

The script checks the format, the lint, the tests, the inputs contract, the
build and the configurator in a browser (skipped without Chrome). It must end
with `Verify: PASS`.

Never commit `dist/`. It is built in the release pull request.

## Any contributions you make will be under the [MIT License](LICENSE)

In short, when you submit code changes, your submissions are understood to be
under the same [MIT License](LICENSE) that covers the project. Feel free to
contact the maintainers if that's a concern.

## Report bugs using GitHub's [issues](https://github.com/nabondance/Trailhead-Stats/issues)

We use GitHub issues to track public bugs. Report a bug by
[opening a new issue](https://github.com/nabondance/Trailhead-Stats/issues/new/choose);
it's that easy!

## Writing Detailed Bug Reports

Quality bug reports are crucial to us as they help identify issues and
facilitate their resolution. When reporting a bug, please ensure you provide the
following information:

### Describe the Bug

Provide a clear and concise description of the bug to help us understand the
issue.

### Steps to Reproduce

List the steps taken to reproduce the bug. Being as specific as possible will
help us find and fix the bug faster.

### Expected Behavior

Describe what you expected to happen when you performed the steps mentioned
above.

### Screenshots

If applicable, add screenshots to help explain the problem. Visuals can aid in
quick understanding of the issue.

### Additional Context

Add any other context about the problem that might be helpful for us to know.

Each bug report should be opened as a new issue in the GitHub repository.
Utilizing the bug report template will ensure that all necessary information is
provided, which will expedite the process of resolving the issue.

## Use a Consistent Coding Style

Be consistent with the existing coding style.

## Use [conventional commits](https://www.conventionalcommits.org/en/v1.0.0/)

```text
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

Common type:
`feat, fix, docs, ci, style, refactor, perf, test, build, chore, revert`

Common scope: `core, deps, ui, config, release, util, auth`

Pull requests are squash merged: the pull request title becomes the only commit
message on `main`, so write it in this format. These titles drive the releases
and the changelog:

- `fix:` gives a patch release.
- `feat:` gives a minor release.
- A `!` after the type or scope gives a major release.

## License

By contributing, you agree that your contributions will be licensed under its
[MIT License](LICENSE).
