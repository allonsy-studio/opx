---
layout: layouts/docs.njk
title: opx init
description: Interactively set up opx for this repo.
eleventyNavigation:
    parent: CLI
    key: opx init
    order: 1
---

Scan the committed tree and interactively wire up opx.

## Synopsis

```sh
opx init [--yes | --accept <names>] [--auto] [--quiet] [--cleanup]
```

## Options

| Flag               | Default | Description                                                                                                                                                              |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--yes`            | `false` | Accept every suggestion that matches your files, without prompting. See [Without prompts](#without-prompts).                                                             |
| `--accept <names>` |         | Accept these plugins without prompting, as comma-separated short names such as `js,md,release`. Unlike `--yes`, it can enable plugins files can't imply, like `release`. |
| `--auto`           | `false` | Only proceed in an interactive terminal. Intended for `postinstall` scripts.                                                                                             |
| `--quiet`          | `false` | Suppress informational output when `--auto` exits early                                                                                                                  |
| `--cleanup`        | `false` | Opt in to the [cleanup suggestions](#cleanup) from your plugins, and the offer to delete empty files                                                                     |

## What it does

1. Creates `.opx/config.json` if there isn't one.
2. For each suggested plugin not yet enabled (`format` is suggested whenever any lint plugin is), asks **Yes**, **No**, or **Later**. "Later" records a deferral in `.opx/state.json` for the current branch.
3. Saves your choices and offers to install any missing packages with the project's [package manager](#package-manager) (npm, Yarn, pnpm, or Bun). An accepted ESLint plugin points at the same config file as your other ESLint plugins when they all share one; `format` always uses its bundled Prettier config. Accepting `ts` installs `lint-js` from its JavaScript-only 1.x range, or upgrades a 0.x release, since 0.x also lints TypeScript.
4. Scaffolds a root `eslint.config.js` composed from your enabled lint plugins. It never overwrites an existing file. When you have one, it prints the import & spread lines that file needs for the plugins you just accepted.
5. Offers to add `"lint": "opx lint"` to your `package.json` scripts.
6. Installs the `post-commit` husky hook, then the [git hooks](../../guides/writing-a-detector/#installing-git-hooks) your enabled plugins declare, printing a line for each, and updates `.gitignore` to ignore `.opx/*` except `.opx/config.json`, which stays tracked.
7. With `--cleanup`, shows the [cleanup suggestions](#cleanup) your enabled plugins make, and offers to delete empty files they replace.

## Without prompts

`--yes` and `--accept` run the whole setup above in one command, with no questions and no terminal needed. They suit scripts and AI agents.

```sh
opx init --yes                  # every plugin your files match
opx init --accept js,md,release # exactly these
```

- They do everything the interactive flow does: write the config, install missing packages, scaffold `eslint.config.js`, add the `lint` script, install the hook, and update `.gitignore`.
- `--yes` never enables `release`, since files can't tell whether you publish. Name it with `--accept`.
- Plugins already enabled are left as they are, and a name opx doesn't know exits `1` before anything changes.
- If the install fails, your choices stay saved, and opx exits `1` and prints the command to run yourself. If the package manager is [ambiguous](#package-manager), opx prints the command and exits `0`.
- A plugin's peer dependencies, such as the `typescript` that `ts` needs, are installed too. See [Peer dependencies](#peer-dependencies).
- While this CLI is a prerelease, packages install from its dist-tag (`@allons-y/opx-lint-js@beta`), because npm can't resolve a bare name that has only prereleases.
- With `--cleanup`, cleanup suggestions are printed and nothing is deleted. `--auto` ignores both flags, so a `postinstall` never changes your project.

## Package manager

opx works out which package manager the project uses, in this order:

1. The `packageManager` field in `package.json`, such as `pnpm@9.0.0`.
2. A lockfile: `yarn.lock`, `pnpm-lock.yaml`, `bun.lock` or `bun.lockb`, `package-lock.json` or `npm-shrinkwrap.json`.
3. The manager that launched opx (`pnpm dlx`, `bunx`, and so on). It ranks last because `npx` reports `npm` in any project.
4. `npm`.

opx looks in the project folder and then up to the repository root, so a workspace member finds the root's lockfile. It never looks above the repository root.

At a workspace root it also adds the flag some versions require: `-w` for pnpm (pnpm 9 and earlier refuse without it; pnpm 10 accepts it) and `-W` for Yarn Classic.

If the signals disagree (the `packageManager` field names one manager and a lockfile another, or several managers have lockfiles), opx doesn't guess. It saves your choices, then prints the install command for you to run instead of running it, and says what conflicts.

## Peer dependencies

A plugin lists the packages it needs from your project, such as `typescript` for `ts`, under `peerDependencies` in its own `package.json`. That is the only place the supported range lives, so a plugin release that supports a new `typescript` major changes nothing in opx.

How they get installed depends on the package manager:

| Manager        | What happens                                                                                                                                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm, pnpm, bun | Current versions install peers with the plugin, within the plugin's range, so opx runs one install. Older versions that don't, or a project that turned the setting off, need the peers installed by hand.                                            |
| Yarn           | Yarn only warns about a missing peer. After the plugin installs, opx reads its `peerDependencies` and installs the ones your project lacks, with the plugin's range, such as `typescript@^5.0.0 \|\| ^6.0.0`. Yarn picks the newest version in range. |

opx skips optional peers and any peer your `package.json` already lists. It never changes a version your project already uses. If that version is outside what the plugin supports, such as TypeScript 7 where lint-ts supports 5 and 6, opx prints a warning that names both and leaves it alone; the plugin may not work until you move to a supported version. npm can also refuse the install over the same conflict. Where it can't read the installed plugin to find its peers, such as under Yarn Plug'n'Play, it says so; install the packages under `peerDependencies` in the plugin's `package.json` yourself.

A peer that npm, pnpm, or bun installs for you isn't added to your `package.json`, and pnpm keeps it out of your top-level `node_modules`. Add it yourself if your own code or scripts use it, such as `typescript` for `tsc`.

## Cleanup

Cleanup is off unless asked for, because it can delete files. Run `opx init --cleanup` to see what each enabled plugin makes unnecessary. `opx init` prints those suggestions and does very little itself. It deletes a file only when **all** of these hold:

1. The plugin suggested it, and it is a regular file inside the repository (not a symlink or a folder).
2. It is **empty**: nothing but whitespace, comments, or `{}`.
3. git can restore it: it is tracked and unchanged since `HEAD`.

It asks once before deleting. Everything else is advice for you to act on. opx never edits `package.json`, never edits your `eslint.config.js`, and never runs a command a plugin suggests, including your package manager.

For example, with `lint-js`, `lint-json`, `lint-md`, or `lint-ts` enabled:

| What                                                                                                                    | What opx does                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An empty `.eslintrc*` or `.eslintignore` that git can restore                                                           | Offers to delete it.                                                                                                                                                                                                                                                                                                                              |
| A legacy ESLint config with content (`.eslintrc*`, `.eslintignore`, `eslintConfig` or `eslintIgnore` in `package.json`) | Tells you opx does not apply it, and where to move what you still want: your override file if you set `lint.<name>`, otherwise a new flat config you point it at. For an `.eslintrc*` file it prints `npx @eslint/migrate-config <file>`, unless a flat config already exists, since that command overwrites one. You run it and delete the file. |
| A package the plugin bundles (`eslint`, `globals`, …) that you list in `devDependencies`                                | Prints the `remove` command for your package manager, with the version the plugin ships, if nothing in the project appears to use it.                                                                                                                                                                                                             |

A package is held back, and shown under "Keeping", when:

- the project uses it: an `import`, `require`, or quoted reference in a source or config file, or a command in a `package.json` script, `.husky` hook, lint-staged config, or workflow;
- it is also listed under `dependencies`, `peerDependencies`, or `optionalDependencies`, which removing it would change; or
- opx cannot list the project's files to check.

A plugin is only consulted when it is enabled and installed. Because the suggestions ship with the plugin, they match the version you have. See [Writing a detector](../../guides/writing-a-detector/) to add them to your own plugin.

## Non-interactive use

With no TTY, `CI` set, or `OPX_NONINTERACTIVE` set, `init` prints the suggestions and the commands to run instead of prompting. Use [`opx init --yes`](#without-prompts) to apply them all at once, or [`opx enable`](../enable/) one at a time. With `--cleanup` it also prints the cleanup suggestions, and changes nothing. `init --auto` (postinstall) never runs cleanup, even with `--cleanup`.
