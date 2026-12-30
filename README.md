# time-safe

Lock text or files locally in a standalone HTML app. Choose a waiting period of **10 seconds to 30 days** and an optional password. The countdown starts when someone requests access. A safe can remain locked for longer than 30 days before that request.

For example, require a 24-hour wait before retrieving an administrator password. **This is an unaudited prototype.** Try a complete recovery with disposable data first. Always keep an independent way to regain administrator access.

## Start here

1. Download **time-safe.html** from [GitHub Releases](https://github.com/howwallace/time-safe/releases), or extract [time-safe.html](time-safe.html) from the source ZIP. Open the file in a current browser. It can run directly from a USB drive. No account, installation or setup is required.
2. Choose **Lock text** or **Lock files**, choose a waiting period and optionally confirm a password. Lock locally and choose a destination folder when prompted. For regular downloads, select **Save locked safe** or **Save all** for a batch.
3. When ready, choose **Open safe**, load the locked copy and select **Request unlock**. The worker starts the wait when it processes your request. Check that the timed copy was saved before closing. Keep both copies until recovery succeeds.

**Large files** — In a supported desktop browser, choose your files and click **Lock locally**. Select a destination folder when prompted. Time-safe streams the results there automatically, including the timed copy when you request access. At recovery, choose a private folder for the decrypted file. Firefox uses downloads and may ask for persistent storage to increase its temporary quota. See [Large files](GUIDE.md#large-files).

At release, open the timed safe, enter any required password and choose **Unlock with drand** while online. The app uses the first Quicknet round at or after the deadline. Rounds are scheduled every three seconds. Publication and network delays can extend the wait. Nothing opens automatically.

The ready-to-use app uses the maintainer's shared [dlay](https://github.com/howwallace/dlay) worker. This experimental service is free and has no availability guarantee. The operator can access the time secret when you request a countdown. If the service disappears before you save a timed copy, you may lose access permanently. You can also [deploy your own worker](#deploy-a-worker).

## How it works

```text
Browser     content + fresh secret (+ optional password) → encrypted .safe
            secret + wait → encrypted envelope → locked safe
On request  envelope → worker → ticket for a future round → timed safe
At release  public Quicknet signature → browser → local recovery
```

Each file gets its own secret. The delay worker decrypts only the envelope, adds the committed wait to its clock and time-locks the secret with tlock-js. It keeps no per-user state, timers or accounts. The client sends no content, filename or password to the worker. The browser fetches the public signature from drand and verifies it locally. Network providers can still see request metadata.

## Deploy a worker

This is optional. [dlay](https://github.com/howwallace/dlay) is the separate open-source worker. Follow its [no-terminal deployment guide](https://github.com/howwallace/dlay#deploy-without-a-terminal) for GitHub and Vercel Hobby. Download [setup.html](setup.html), open it locally and use **Create a key for a new deployment**. Save the app paired with the new production domain. The standard download will continue to use the shared service.

## Upgrade

This release supports delayed safes only. Fixed-date safes require an earlier client. The updated worker rejects locked copies with delays over 30 days. Previously issued timed copies of delayed safes still work.

For the shared service, download the new **time-safe.html** and keep the old app until you verify recovery. If you used the shared alpha.1 app, download the current app directly. Setup preserves the old address. The shared service moved to `dlay-purware.vercel.app` and kept the same public key, so existing locked copies still work with the new app.

For a custom worker, open the new setup page and choose **Choose existing app**. Select the old configured HTML, verify the displayed domain, then save the new app. Setup reads the public key and URL locally. **Do not generate a replacement key.** Keep the old app and worker available while testing old and new safes. For worker updates, review the release changes and keep the same project, stable domain and production key.

## Limits and trust

- Anyone holding a locked copy can start its countdown without the password. Each request creates an independent ticket. A distributed timed copy cannot be revoked. A password adds a separate requirement after release. Forgotten passwords cannot be reset and weak ones can be guessed offline.
- The operator can recover the time secret early from an envelope. If you control the deployment, private key or backups, you can bypass your own delay. For self-control, use an independent operator and verify the app they supply. A modified client could read everything you enter.
- Losing the worker and its key can permanently strand locked copies. A saved timed copy needs only the app, the relevant drand signature and any password. [drand](https://docs.drand.love/) depends on enough participants remaining available and a threshold of them never cooperating to sign early. If Quicknet stops before your round, recovery may be impossible.
- Originals remain untouched. Download names expose the original filename with `.safe` appended. You can rename the outer file. Text is limited to 10 MiB. Files use 4 MiB chunks with no application size cap. Browser storage, RAM and disk limits still apply. Temporary storage may contain plaintext. Clear the app after downloads finish. Secure erasure is not guaranteed.

See the [client guide](GUIDE.md) for batch handling, storage fallbacks and format details.

## Build and test

From the repository root, use Node.js 22.22 or 24 with npm.

```sh
cd src
npm ci
npm run build
npm test
npx playwright-core install chromium firefox webkit
node browser-test.mjs chromium
node browser-test.mjs firefox
node browser-test.mjs webkit
git diff --exit-code -- ../time-safe.html ../setup.html
```

Linux may also need Playwright's browser system libraries. The build embeds all scripts, fonts and notices in the two standalone files. Tests use ephemeral keys, a recorded signed round and a local test implementation. To check interoperability with a separately built dlay checkout, set `DLAY_WORKER` to the absolute path of its `worker.js` before running the tests. Both modes run without production credentials.

[public-worker.json](src/public-worker.json) contains only the shared endpoint and RSA public key used to build the ready-to-use app. Never put a private key there. Setup remains independent of this configuration.

## License

[MIT](LICENSE) for the project code. Bundles include third-party notices, including MIT for tlock-js and drand-client and BSD-3-Clause for ieee754. Embedded Space Grotesk remains under the [SIL Open Font License 1.1](src/font/LICENSE). Preserve the notices when redistributing.
