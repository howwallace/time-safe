# Security

time-safe is an unaudited prototype. Test with disposable data and keep an independent recovery plan.

## Report privately

Use **Security → Report a vulnerability** on the project's GitHub repository to [submit a private report](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately). If unavailable, open an issue asking the maintainer to enable private reporting. Leave all details out of that issue.

Include the version, browser, operating system, expected and observed behavior, and minimal reproduction steps using synthetic data. Never send real safes, configured apps, credentials or private keys. Test only your own local setup.

## Client trust

The downloaded app can read everything you enter. Obtain it from a trusted release and check the published checksum. Protect release access and review changes to the bundled app, setup page and shared worker configuration. Only the public key and endpoint belong in this repository.

The operator can access the time secret when processing a request. A worker outage can strand locked copies. Keep the matching app, save the timed copy and verify recovery. Report service implementation issues privately to [dlay](https://github.com/howwallace/dlay/security).
