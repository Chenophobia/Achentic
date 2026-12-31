# ACH-71 report

## Changed
- `com.achentic.mission-control.plist` asks for `ProcessType` `Interactive`, so the page is not held back while builders work.
- `setup/status.sh` prints the class the installed page service file asks for. On `Background` it adds one line saying the page will be slow, and the three commands that change it.
- Nothing loads, stops or rewrites a service. `install-services.sh` and `update-running-copy.sh` are untouched.

## Removed or simplified
Nothing could go: one value and one read in an existing loop.

## Proof
- Before the change the three new tests failed (4 pass, 3 fail); after it `install-services.test.mjs` is 7 of 7. The failing tests are their own commit.
- The status tests run the real `status.sh` against a made-up home, with a stand-in `launchctl` that records only `print` calls.
- `sh scripts/gates.sh`: `tests 859, pass 859, fail 0`, `gates: ok`.

## Gate failures
None.

## Not verified
- Page speed under load: no service loaded or measured (the ticket leaves that to the live machine).
- `status.sh` reads the file, not the loaded service: after editing the file, it needs `bootout` and `bootstrap`.
- The browser check was not requested from here; no screen changed.

## Follow-up for whoever files tickets
- `setup/agent-user/install-daemon.sh` still writes `Background` for its `mission-control` job, and `status.sh` does not check that daemon. The ticket limits the change to the one template.
- On the owner's machine, `--replace` also rewrites the other hand-made service files (dated copies are kept). Changing only the page's file by hand avoids that.
