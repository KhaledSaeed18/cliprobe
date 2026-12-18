# Changelog

## [1.12.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.11.4...v1.12.0) (2026-12-18)

### Features

* add the hangup check, for programs that outlive their terminal ([c422ecf](https://github.com/KhaledSaeed18/cliprobe/commit/c422ecf4e89b5e6b8bb03e1b3d8a5e7708f1bcab))

## [1.11.4](https://github.com/KhaledSaeed18/cliprobe/compare/v1.11.3...v1.11.4) (2026-12-18)

### Bug Fixes

* **cli:** exit 2 without a temporary folder, and write to a socket stdout ([092de00](https://github.com/KhaledSaeed18/cliprobe/commit/092de00a7501d9b8f5a9107aec8cb37ee9af562c))
* **config:** read a config file that starts with a byte order mark ([cb05183](https://github.com/KhaledSaeed18/cliprobe/commit/cb05183b2b443f9c5619f65221ba0e5b5ab9c2d1))
* kill a detached child of a program that exits at once ([36fa8a0](https://github.com/KhaledSaeed18/cliprobe/commit/36fa8a0ba34c6a13374587dffa19ea67a08fd04a))
* **slow-pipe:** skip every output over 64 MiB, as documented ([3292eb0](https://github.com/KhaledSaeed18/cliprobe/commit/3292eb09c2aa9e8e2023d8fabe979f7f80b4447e))

## [1.11.3](https://github.com/KhaledSaeed18/cliprobe/compare/v1.11.2...v1.11.3) (2026-12-06)

## [1.11.2](https://github.com/KhaledSaeed18/cliprobe/compare/v1.11.1...v1.11.2) (2026-12-06)

## [1.11.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.11.0...v1.11.1) (2026-12-06)

## [1.11.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.10.0...v1.11.0) (2026-12-06)

### Features

* **slow-pipe:** warn when the end of the output is lost in a slowly read pipe ([00759ba](https://github.com/KhaledSaeed18/cliprobe/commit/00759baaa18a4aca469a615a0f1cd9f96e5179dd))

## [1.10.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.9.0...v1.10.0) (2026-12-06)

### Features

* **api:** export probe() and the typed report as a library ([30fa2d8](https://github.com/KhaledSaeed18/cliprobe/commit/30fa2d8dd482c3629a75c62bccbc461c3ef77471))

## [1.9.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.8.1...v1.9.0) (2026-12-06)

### Features

* **report:** add --format github for annotations in GitHub Actions ([b524c71](https://github.com/KhaledSaeed18/cliprobe/commit/b524c7111cb8c0a693780ac71cb21625d427b994))

## [1.8.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.8.0...v1.8.1) (2026-12-06)

## [1.8.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.7.1...v1.8.0) (2026-12-06)

### Features

* **config:** read the run from cliprobe.config.json and accept known findings ([73e6a8d](https://github.com/KhaledSaeed18/cliprobe/commit/73e6a8dac59252af6c3ba12f8e152c19f48f6e30))

## [1.7.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.7.0...v1.7.1) (2026-12-06)

## [1.7.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.6.1...v1.7.0) (2026-12-02)

### Features

* **write-error:** warn when a program exits 0 or crashes as writes to stdout fail ([ae1ca45](https://github.com/KhaledSaeed18/cliprobe/commit/ae1ca450cf4ad82ede91194b26659fb7449832f5))

### Bug Fixes

* **cli:** report a failed write to stdout and exit 2 ([d07118e](https://github.com/KhaledSaeed18/cliprobe/commit/d07118e3bf99265725d2e7a70f173ed570551e91))

## [1.6.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.6.0...v1.6.1) (2026-11-25)

## [1.6.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.5.1...v1.6.0) (2026-11-25)

### Features

* **pty:** read the terminal settings a program leaves behind ([5e7f317](https://github.com/KhaledSaeed18/cliprobe/commit/5e7f317f636c833d57d45b1dbad17362136dfc67))
* **restore:** warn when a program leaves the terminal in raw mode ([67abedb](https://github.com/KhaledSaeed18/cliprobe/commit/67abedbd4ac85fdd00d139b991d4defd2155f48f)), closes [#35](https://github.com/KhaledSaeed18/cliprobe/issues/35)

## [1.5.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.5.0...v1.5.1) (2026-11-25)

### Bug Fixes

* **ctrl-c:** skip a silent --bare probe that outlives Ctrl-C ([4914f6a](https://github.com/KhaledSaeed18/cliprobe/commit/4914f6ad865236389dbe555f067939e21452c558)), closes [#43](https://github.com/KhaledSaeed18/cliprobe/issues/43)

## [1.5.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.4.4...v1.5.0) (2026-11-25)

### Features

* **pipe-escapes:** warn on the other escape sequences in a pipe ([a3e1bb6](https://github.com/KhaledSaeed18/cliprobe/commit/a3e1bb672054d395f3c5e88fe055d3a39e7ef585)), closes [#42](https://github.com/KhaledSaeed18/cliprobe/issues/42)

## [1.4.4](https://github.com/KhaledSaeed18/cliprobe/compare/v1.4.3...v1.4.4) (2026-11-25)

### Bug Fixes

* **baseline:** say "1 line", not "1 lines" ([12dbfdf](https://github.com/KhaledSaeed18/cliprobe/commit/12dbfdfaa35bfc341e1a9c927bb7a841460390cc))
* **control-chars:** name each probe in the skip without {fixture} ([7b2a6b2](https://github.com/KhaledSaeed18/cliprobe/commit/7b2a6b29c5ebaa711b9c2bdb79b6460c1733ad32))
* **report:** make human evidence unambiguous and keep rows narrow ([b336fba](https://github.com/KhaledSaeed18/cliprobe/commit/b336fbadb27a5cd42b6fa1722e1acb5d425583da)), closes [#38](https://github.com/KhaledSaeed18/cliprobe/issues/38)

## [1.4.3](https://github.com/KhaledSaeed18/cliprobe/compare/v1.4.2...v1.4.3) (2026-11-25)

### Bug Fixes

* **pty:** name the package that has script(1) on Fedora ([0dc839c](https://github.com/KhaledSaeed18/cliprobe/commit/0dc839c5e5d31c2f681b7ec78b309c55c201bd32)), closes [#36](https://github.com/KhaledSaeed18/cliprobe/issues/36)
* say when a skipped probe exited with a failure code ([cc78446](https://github.com/KhaledSaeed18/cliprobe/commit/cc78446ee4a4257c1da1c8e86e6c2197310f9c79)), closes [#29](https://github.com/KhaledSaeed18/cliprobe/issues/29)

## [1.4.2](https://github.com/KhaledSaeed18/cliprobe/compare/v1.4.1...v1.4.2) (2026-11-22)

### Bug Fixes

* **args:** reject a --timeout that setTimeout would overflow ([a10ef51](https://github.com/KhaledSaeed18/cliprobe/commit/a10ef51084b2c0af56aae3a385d0c2d19152daaf)), closes [#30](https://github.com/KhaledSaeed18/cliprobe/issues/30)
* **args:** reject an option where an option's value should be ([f81da34](https://github.com/KhaledSaeed18/cliprobe/commit/f81da34b4ae59f9cc1009501cbc7df822ccebfdc)), closes [#31](https://github.com/KhaledSaeed18/cliprobe/issues/31)
* check the --output-file path before running any probe ([0fb6490](https://github.com/KhaledSaeed18/cliprobe/commit/0fb6490097d5aa020d18afb649e86c61215ae0bd)), closes [#33](https://github.com/KhaledSaeed18/cliprobe/issues/33)
* **report:** write --output-file through symlinks, FIFOs and /dev/stdout ([6b7418a](https://github.com/KhaledSaeed18/cliprobe/commit/6b7418a6e9c8ccc4be2d1c91314dc9df65fbaac5)), closes [#32](https://github.com/KhaledSaeed18/cliprobe/issues/32)

## [1.4.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.4.0...v1.4.1) (2026-11-20)

### Bug Fixes

* report targets that cannot run instead of judging them ([3f9b98b](https://github.com/KhaledSaeed18/cliprobe/commit/3f9b98bd71b702f740cd90809538d6be932815ce)), closes [#34](https://github.com/KhaledSaeed18/cliprobe/issues/34)
* **report:** escape the reason in the human report ([5320ce2](https://github.com/KhaledSaeed18/cliprobe/commit/5320ce23e9b97451e4135ecf493c10cc1b75fd5b)), closes [#40](https://github.com/KhaledSaeed18/cliprobe/issues/40)
* **stdin:** give slow programs time before blaming an open stdin ([1b94f86](https://github.com/KhaledSaeed18/cliprobe/commit/1b94f860b38a3ddd5a8a13241a7a0525d43ca3ca)), closes [#39](https://github.com/KhaledSaeed18/cliprobe/issues/39)

## [1.4.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.3.0...v1.4.0) (2026-11-20)

### Features

* **ctrl-c:** warn when processes that ignored the Ctrl-C are left running ([d84333f](https://github.com/KhaledSaeed18/cliprobe/commit/d84333f89657e4cdbb2125b7c7999a6d446aec42)), closes [#28](https://github.com/KhaledSaeed18/cliprobe/issues/28)

### Bug Fixes

* **run:** judge each run on the program's exit and kill what it left running ([dd9c963](https://github.com/KhaledSaeed18/cliprobe/commit/dd9c963dda5d8fd02add7aa32b9aafc0d757a74d)), closes [#27](https://github.com/KhaledSaeed18/cliprobe/issues/27) [#41](https://github.com/KhaledSaeed18/cliprobe/issues/41)
* stop the probes and remove temp dirs when cliprobe is interrupted ([3fef818](https://github.com/KhaledSaeed18/cliprobe/commit/3fef8185e266173104d9fd813708e6850cc08689)), closes [#26](https://github.com/KhaledSaeed18/cliprobe/issues/26)

## [1.3.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.2.1...v1.3.0) (2026-11-20)

### Features

* **skills:** add the official agent skill for testing CLIs ([8e2f5d6](https://github.com/KhaledSaeed18/cliprobe/commit/8e2f5d6dd113d5149493f0a951f87b3b6681e7d1))

## [1.2.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.2.0...v1.2.1) (2026-11-20)

## [1.2.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.1.1...v1.2.0) (2026-11-16)

### Features

* **cli:** add --probe to run several invocations in one run ([f28deaa](https://github.com/KhaledSaeed18/cliprobe/commit/f28deaab24f9fe95461f44c2e6ec85eb5d3908c9))

## [1.1.1](https://github.com/KhaledSaeed18/cliprobe/compare/v1.1.0...v1.1.1) (2026-11-16)

## [1.1.0](https://github.com/KhaledSaeed18/cliprobe/compare/v1.0.0...v1.1.0) (2026-11-16)

### Features

* **cli:** add --strict to fail on warnings, and --skip to leave checks out ([442e51d](https://github.com/KhaledSaeed18/cliprobe/commit/442e51d127daa262bc462c8a057aee34c7ede7ce))

## [1.0.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.10.0...v1.0.0) (2026-11-16)

### ⚠ BREAKING CHANGES

* **json:** per-check fields in the JSON report moved from each
result into result.details, e.g. result.sentAfterMs is now
result.details.sentAfterMs.

### Features

* **json:** nest each check's fields under details and ship schema.json ([25ccf0a](https://github.com/KhaledSaeed18/cliprobe/commit/25ccf0a0f3b398d13c047582b1a43403eb5802c1))

## [0.10.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.9.0...v0.10.0) (2026-11-16)

### Features

* **sigterm:** warn when a program ignores SIGTERM or leaves children running ([e2c77d8](https://github.com/KhaledSaeed18/cliprobe/commit/e2c77d84b94ab8a45618e9c53f8411a621db93d2))

## [0.9.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.8.0...v0.9.0) (2026-11-16)

### Features

* **ctrl-c:** leave stdin open, as a terminal does ([750f876](https://github.com/KhaledSaeed18/cliprobe/commit/750f87601c83f4e734417594d3ff3e021dc56cf3))

## [0.8.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.7.1...v0.8.0) (2026-11-16)

### Features

* **pipe-escapes:** fail on escape sequences in a pipe ([4a9fd72](https://github.com/KhaledSaeed18/cliprobe/commit/4a9fd722156b65f125b8aa449a9205e97efea7cb))

## [0.7.1](https://github.com/KhaledSaeed18/cliprobe/compare/v0.7.0...v0.7.1) (2026-11-13)

## [0.7.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.6.0...v0.7.0) (2026-11-12)

### Features

* **closed-pipe:** fail a command that keeps running and crashes on a closed stdout ([bdf6fba](https://github.com/KhaledSaeed18/cliprobe/commit/bdf6fba1373dd888da56f415ef9f5335eff00bef))

## [0.6.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.5.0...v0.6.0) (2026-11-12)

### Features

* add --bare to probe a command with no arguments ([073fdc4](https://github.com/KhaledSaeed18/cliprobe/commit/073fdc417c8eaf31684165261755b6a9366cc9b7))
* **baseline:** label which stream the evidence line came from ([da8e3d1](https://github.com/KhaledSaeed18/cliprobe/commit/da8e3d11015a227daca1c375a24d6bf8c3541e40))
* **control-chars:** judge a command that keeps running on what reached the terminal ([5138ec0](https://github.com/KhaledSaeed18/cliprobe/commit/5138ec0552a8916532c4f71783e2f9b8c525611d))
* judge a command that keeps running on what it did before the timeout ([9604a7c](https://github.com/KhaledSaeed18/cliprobe/commit/9604a7c653541b2e333a0dddcab3bd94cfdb936b))
* report a missing command once, before any check ([3e64512](https://github.com/KhaledSaeed18/cliprobe/commit/3e64512f82ea6d6af9440ab38bd8f187c4ff120a))
* show probe arguments shell-quoted in reports ([a2f705f](https://github.com/KhaledSaeed18/cliprobe/commit/a2f705fc888fcac58f2adc13b45ef78f04716279))

### Bug Fixes

* **help:** say that the stdin check uses an open pipe ([98b123b](https://github.com/KhaledSaeed18/cliprobe/commit/98b123b272f4180c8ebeb328ed6da268ecac1be8))
* line up evidence when the args hold {fixture} ([0d2c7e1](https://github.com/KhaledSaeed18/cliprobe/commit/0d2c7e1bf1122126143c99fd052c8c4e0864baed))
* **pipe-escapes:** leave {fixture} file names to control-chars ([380bdf8](https://github.com/KhaledSaeed18/cliprobe/commit/380bdf8e25d84722eadd9a4f65a9eaccca2d39c4))

## [0.5.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.4.1...v0.5.0) (2026-11-12)

### Features

* add the restore check ([049bbd4](https://github.com/KhaledSaeed18/cliprobe/commit/049bbd49c26fe12c8adcd8168e2a0ce9fc2a7f17))
* **core:** find terminal modes that output leaves switched on ([b2ed60a](https://github.com/KhaledSaeed18/cliprobe/commit/b2ed60a726e20d759b71e86212dd8b0a10ab3dbc))
* **core:** look up a command on PATH ([beaf935](https://github.com/KhaledSaeed18/cliprobe/commit/beaf935220c2bf94c23eaabf31cd7ea4080f83ae))
* **core:** type input into the pseudo-terminal ([a2db9fd](https://github.com/KhaledSaeed18/cliprobe/commit/a2db9fdef8ec5513ab210c55e099529a6f146530))

## [0.4.1](https://github.com/KhaledSaeed18/cliprobe/compare/v0.4.0...v0.4.1) (2026-11-12)

## [0.4.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.3.0...v0.4.0) (2026-11-11)

### Features

* add the stdin check ([f1fa667](https://github.com/KhaledSaeed18/cliprobe/commit/f1fa667811826f1113cbba44981a6df68d580290))
* **core:** run a program with stdin as an open or closing pipe ([d4c0a8d](https://github.com/KhaledSaeed18/cliprobe/commit/d4c0a8dea8200157dd986d40a5310c0702fcaa80))

## [0.3.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.2.0...v0.3.0) (2026-11-11)

### Features

* add the pipe-escapes check ([e6fbf46](https://github.com/KhaledSaeed18/cliprobe/commit/e6fbf4602878e82374c2ada4994dccacb9c17e01))
* **core:** detect terminal control codes other than color ([dd34544](https://github.com/KhaledSaeed18/cliprobe/commit/dd345440cc89f2f1774999d222d684d8eff63a42))

### Bug Fixes

* **core:** name the package that provides script(1) on Alpine ([c07490d](https://github.com/KhaledSaeed18/cliprobe/commit/c07490ddefb78f12b7bc0c92d8b240b8fdd0cf4b))

## [0.2.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.1.0...v0.2.0) (2026-11-11)

### Features

* **cli:** choose the output format with --format ([35ae9e6](https://github.com/KhaledSaeed18/cliprobe/commit/35ae9e6b0f1d713a118c93572beec16902743728))
* **cli:** write the report to a file with --output-file ([1fd4a23](https://github.com/KhaledSaeed18/cliprobe/commit/1fd4a238acc7d636e93c2dece214926ce015cbd4))
* **report:** add a JUnit XML format for CI test reports ([e4d384c](https://github.com/KhaledSaeed18/cliprobe/commit/e4d384c6b4bf5a07b1260e92cf2e418d44cb7c53))
* **report:** add a Markdown format for CI summaries and PR comments ([263c564](https://github.com/KhaledSaeed18/cliprobe/commit/263c56425b7adbd4ed7d2872b90549bf30e36c44))

## [0.1.0](https://github.com/KhaledSaeed18/cliprobe/compare/v0.0.1...v0.1.0) (2026-11-11)

### Features

* add --check to run only the named checks ([71404d2](https://github.com/KhaledSaeed18/cliprobe/commit/71404d28847afcf4ac53497ba886f2c3035fe4a4))
* add a {fixture} placeholder for a directory of hostile file names ([a844791](https://github.com/KhaledSaeed18/cliprobe/commit/a84479155adc39ca9ed6592fa2e526af6183d65c))
* add info checks, starting with startup time ([eaca4fb](https://github.com/KhaledSaeed18/cliprobe/commit/eaca4fbd7d28e64e36ac79258fc101a7245db594))
* add the baseline info check ([99ad43c](https://github.com/KhaledSaeed18/cliprobe/commit/99ad43c3cdbade3e6d4d4f6b10744b898ac9b00a))
* add the color check ([b30bcdd](https://github.com/KhaledSaeed18/cliprobe/commit/b30bcdd5b02846c5810e53d3e44c4e7624fc5961))
* add the control-chars check ([5aec42f](https://github.com/KhaledSaeed18/cliprobe/commit/5aec42f268697bc7364f35c3f4dd1e5474f8693a))
* add the ctrl-c check ([ce972ee](https://github.com/KhaledSaeed18/cliprobe/commit/ce972ee0e35eba495742396e3b0227fe407b3602))
* **core:** add a PTY runner built on script(1) ([f85430d](https://github.com/KhaledSaeed18/cliprobe/commit/f85430d2f9f41d84d25b8262440fd0c3e90aabdf))
* **core:** detect color and style escape codes in output ([2385ce3](https://github.com/KhaledSaeed18/cliprobe/commit/2385ce375d6c20ce40f2628abb0eaeec34436a10))
* **core:** send a signal to the process group after a delay ([85ef378](https://github.com/KhaledSaeed18/cliprobe/commit/85ef378eb17456cb8258a35c3a9aa3ddd5445da8))
* report one skip when a check cannot apply to the whole target ([febb277](https://github.com/KhaledSaeed18/cliprobe/commit/febb277f77b70a7b64ff46ab80a45bd9241c1ca6))

### Bug Fixes

* escape every control and bidi character from targets in reports ([3f33452](https://github.com/KhaledSaeed18/cliprobe/commit/3f334521218277b3d7a28f33f6294e46c00ee063))
