---
name: nitro-ui-upgrade
description: Apply pending NitroUI native project migrations after upgrading the framework packages in an app repository.
---

Run `bun run nitro-ui upgrade --json` from the app root. This is read-only. It reports the installed SDK, the adopted native revisions for each platform, and absolute paths to pending migration guides in `platforms[].migrations`. Absent platforms have no pending migrations.

When the status is `pending`, read the returned guides in revision order and apply their changes to the existing native project. `ios/`, `android/` and `Modules/` belong to the app. Preserve custom delegates, Activities, signing, capabilities, targets and native implementations. Use the installed CLI's `ios/` and `android/project/` templates as a reference for targeted changes; never replace an existing native project with the template.

Run `bun run nitro-ui prepare`, the app's typecheck, and a build for each affected platform. Exercise affected native behavior when a migration changes startup or module registration. After the required changes pass validation, run `bun run nitro-ui upgrade --complete --platform <ios|android>` for the validated platform. Commit its `nitro-ui.json` with the native changes. If validation cannot finish, leave the migration pending and explain what remains.

An SDK version change alone does not require native edits when the native revision is already current. Preparation refreshes the generated package graph in `.nitro/`; do not edit its manifests, links or registration code.
