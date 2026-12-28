# time-safe · client guide

Open **time-safe.html** to use the shared worker immediately. The service may become unavailable. Keep the app and save each timed copy as soon as you request access. Fixed dates work independently of the worker.

To upgrade a custom deployment, open setup.html locally. Select your current time-safe HTML file from your existing deployment and check the displayed domain. Save the new HTML app, keep the original client, and test with disposable data. The upgrade extracts only a public key and a vercel.app endpoint from the selected file. It does not contact Vercel or change the key. Do not use **Create a key for a new deployment** for an existing worker.

## Locking and opening

Select Lock text or Lock files. Choose either release policy.

1. **After delay** keeps the safe locked indefinitely. Anyone with a copy can start the countdown. Select **Save locked safe**. When ready, select **Request unlock**, then **Save timed safe**. Requests cannot be cancelled.
2. **On date** creates a timed copy immediately using drand Quicknet, without contacting the worker. Enter a future date using the device's local time zone. Check the displayed release time before relying on it. The first eligible round can be up to three seconds later. Network delays can postpone retrieval. A repeated hour at the autumn clock change uses the first occurrence. No file is automatically opened or deleted.

Leave both password fields blank for time-only protection. Otherwise use a strong, unique passphrase and confirm it exactly. Passwords cannot be reset. Keep the password separate from the safe. The password is required to decrypt after release. It does not restrict starting the countdown. After release, weak passwords are vulnerable to offline guessing.

Save the timed copy before closing. Use **Open safe** to load it. When the time lock expires, enter your password if prompted and select **Unlock with drand**. Wait for downloads to finish before clearing. Verify recovery with disposable data. The delay operator must be trusted to enforce the wait. All timed releases depend on the corresponding drand signature becoming available.

Password protection derives 256 bits locally with PBKDF2-HMAC-SHA256 (600,000 iterations, 16 random salt bytes). HKDF-SHA256 combines the 32-byte time secret as input key material with the derived bytes as salt and time-safe/password/v1 as context. The resulting AES-GCM key protects the message or file. Passwords are never sent to the worker or drand.

## Multiple files

In **Lock files**, select several files at once or use **Add more files**. Remove unwanted entries before locking. The same time policy and optional password apply to each selection. Files are processed sequentially with independent keys. There is no app-imposed file count limit. Allow temporary space for the entire batch. If temporary storage is blocked, the browser may hold all encrypted outputs in memory.

Each download appends .safe to the original name. For example, report.pdf becomes report.pdf.safe. Duplicate names in a batch get numbered suffixes, such as report.pdf (2).safe. The outer filename is visible to anyone who sees the download. You can rename it without affecting recovery. Each safe restores the original filename, so avoid overwriting earlier copies when saving decrypted files with identical names.

Choose **Save all** and allow multiple downloads, or use **Save** on individual rows. Check that every download finishes before clearing. If a batch only partly succeeds, save those results and retry the remaining files separately. Original files stay untouched.

Open each file independently with **Open safe**. For delayed safes, **Request unlock** starts only that file’s countdown. Save the resulting .timed.safe copy. Fixed-date safes share one release time. Choose a date far enough ahead for the whole batch to finish.

## Compatibility and limits

The client reads legacy v1 and v2 safes. Text uses JSON (10 MiB limit) and files use the streaming binary format. Use the v3 app for new password-protected or fixed-date safes. A fresh file key protects a filename and independent 4 MiB AES-GCM records. The length, position, envelope and key identifier are authenticated. The fixed 8 KiB header includes space for the timed ticket. The worker still receives only the encrypted key package. Updating the ticket does not re-encrypt the content, though downloading another copy takes more disk space.

Temporary files may contain plaintext during recovery. Select **Clear and start over** after saving. The app attempts cleanup on exit and on the next run, without a secure-erasure guarantee. Use a trusted computer. The app prefers origin-private file storage, then IndexedDB-backed blobs. Browser quota, memory, download and destination filesystem limits still apply. Browser buffering is outside the app's control. Where neither storage option works, a confirmation precedes the in-memory fallback. Cancel for very large files. No plugin or browser-specific save dialog is required.
