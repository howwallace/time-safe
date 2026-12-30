# time-safe · client guide

Open **time-safe.html** to use the shared worker immediately. The service may become unavailable. Keep the app and save each timed copy as soon as you request access.

To upgrade a custom deployment, open setup.html locally. Select your current time-safe HTML file from your existing deployment and check the displayed domain. Save the new HTML app, keep the original client, and test with disposable data. The upgrade extracts only a public key and a vercel.app endpoint from the selected file. It does not contact Vercel or change the key. Do not use **Create a key for a new deployment** for an existing worker.

## Locking and opening

Select **Lock text** or **Lock files**. Set a waiting period from 10 seconds to 30 days. Lock locally and select **Save locked safe**. Anyone with a copy can start the countdown. When ready, open the locked copy, select **Request unlock**, then **Save timed safe**. Requests cannot be cancelled.

Leave both password fields blank for time-only protection. Otherwise use a strong, unique passphrase and confirm it exactly. Passwords cannot be reset. Keep the password separate from the safe. The password is required to decrypt after release. It does not restrict starting the countdown. After release, weak passwords are vulnerable to offline guessing.

Save the timed copy before closing. Keep both copies until recovery succeeds. The app checks the ticket format, network and round, but can only verify recovery after release. If the service reply is rejected, keep the locked copy and retry. Use **Open safe** to load it. When the time lock expires, enter your password if prompted and select **Unlock with drand**. Wait for downloads to finish before clearing. Verify recovery with disposable data. The delay operator must be trusted to enforce the wait. All timed releases depend on the corresponding drand signature becoming available.

Password protection derives 256 bits locally with PBKDF2-HMAC-SHA256 (600,000 iterations, 16 random salt bytes). HKDF-SHA256 combines the 32-byte time secret as input key material with the derived bytes as salt and time-safe/password/v1 as context. The resulting AES-GCM key protects the message or file. Passwords are never sent to the worker or drand.

## Large files

In **Lock files**, choose your files as usual. Leave **Choose destination folder** selected and click **Lock locally** or **Lock files** for a batch. Pick a trusted folder with room for the outputs and grant write access. Cancelling keeps your file selection. The app streams each safe directly to the selected folder, including files from different source folders. Existing names get numbered suffixes. Folder saves shorten long output names to 240 UTF-8 bytes, leaving room for temporary file suffixes. The original filename stays encrypted inside the safe.

**Request unlock** saves a separate timed copy in the same folder. Wait for the saved filename before closing. If saving fails, select **Retry saving timed safe** and choose a writable folder. Cancelling leaves the ticket available for another retry. The countdown continues.

**Unlock with drand** always asks you to choose a folder for the decrypted file when using folder saving, even in the same session. Choose a private location. Cancelling leaves the safe ready to unlock. The plaintext filename starts with `Recovered - `. Clearing the app leaves saved files in place and forgets the folder.

When reopening a file with **Open safe**, the app asks for a destination when you select **Request unlock** for a locked safe or **Unlock with drand** for a timed safe. Cancelling the folder picker sends no request. If a request fails when reopening a locked safe, the app asks for the destination again on retry.

Folder saving requires a browser with folder write access, such as desktop Chrome or Edge. You can select **Use regular downloads** before locking or opening a file. Browsers without folder access use downloads automatically, as do text and legacy v1 safes. Browser storage limits can prevent a large download even with free disk space.

### Firefox

Firefox uses regular downloads. Before locking files or recovering a file, the app checks whether temporary browser storage can hold the output. If it looks too small, Firefox may ask to allow persistent storage. Granting permission can raise the quota. The permission may outlast the current session. If access is denied or space is still insufficient, try a smaller batch or a browser with folder write access.

Allow space for both the temporary output and the download. Wait for the download to finish, then select **Clear and start over**. Recovered temporary files contain plaintext. If the browser no longer prompts after a denial, review the site's storage permissions.

## Multiple files

In **Lock files**, select several files at once or use **Add more files**. Remove unwanted entries before locking. The same waiting period and optional password apply to each selection. Files are processed sequentially with independent keys. There is no app-imposed file count limit. For regular downloads, allow temporary space for the entire batch. If temporary storage is blocked, the browser may hold all encrypted outputs in memory.

Each download appends .safe to the original name. For example, report.pdf becomes report.pdf.safe. Duplicate names in a batch get numbered suffixes, such as report.pdf (2).safe. The outer filename is visible to anyone who sees the download. You can rename it without affecting recovery. Recovery replaces unsafe filename characters with underscores, removes trailing spaces and dots, and uses recovered-file for empty or reserved names. Check the suggested name before saving to avoid overwriting an earlier copy.

Choose **Save all** and allow multiple downloads, or use **Save** on individual rows. Check that every download finishes before clearing. If a batch only partly succeeds, save those results and retry the remaining files separately. Original files stay untouched.

Open each file independently with **Open safe**. **Request unlock** starts only that file’s countdown. Save the timed copy. For example, report.pdf.safe becomes report.pdf.timed.safe.

## Compatibility and limits

The client reads v1 and v2 delayed safes. Text uses JSON (10 MiB limit) and files use the streaming binary format. A fresh file key protects a filename and independent 4 MiB AES-GCM records. The length, position, envelope and key identifier are authenticated. The fixed 8 KiB header includes space for the timed ticket. The worker still receives only the encrypted key package. Updating the ticket does not re-encrypt the content, though downloading another copy takes more disk space.

Temporary files may contain plaintext during recovery. Select **Clear and start over** after saving. The app attempts cleanup on exit and on the next run, without a secure-erasure guarantee. Use a trusted computer. For regular downloads, the app prefers origin-private file storage, then IndexedDB-backed blobs. Browser quota, memory, download and destination filesystem limits still apply. Browser buffering is outside the app's control. Where neither storage option works, a confirmation precedes the in-memory fallback. Cancel for very large files. No plugin or browser-specific save dialog is required.
