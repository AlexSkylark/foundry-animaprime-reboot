# Releasing a version

The owner decides when. Versions follow [semver](https://semver.org): the last number for repairs, the middle one for something new, the first when a world cannot go back. Before 1.0.0 the middle number stands for both.

1. The smoke checklist (`work/smoke-checklist.md`) has been run on the build, on a copy of a real world.
2. In `CHANGELOG.md`, turn "Unreleased" into `## <version> — <date>`, and set the same version in `package.json` (`npm version <version> --no-git-tag-version`). Commit and push.
3. Try it: _Actions_, _Release_, _Run workflow_. It does everything but publish; the files are at the end of that run.
4. `git tag v<version>` and `git push origin v<version>`. The workflow checks, builds and publishes:

   | File                             | For                                                                   |
   | -------------------------------- | --------------------------------------------------------------------- |
   | `system.json`                    | the manifest address in the README, always that of the latest version |
   | `animaprime-reboot.zip`          | what Foundry installs                                                 |
   | `animaprime-world-converter.zip` | GMs with a world of the old system                                    |

5. Install it from the manifest address into a Foundry that does not have it, and open a world.

**The repository has to be public** for this: Foundry and The Forge fetch the manifest without a login. Until then the zip of a run can be unpacked into `Data/systems/animaprime-reboot` by hand.

A mistake in a release is repaired by the next version. Do not move a tag: whoever has the version would keep the old files.
