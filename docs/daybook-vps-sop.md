# Daybook VPS operating procedure

The hosted Daybook is the working copy after cutover. Its files are independent of any Daybook instance running on the Mac. Use Git for application releases and SSH or SCP for data. Keep journals, traces, provider keys, Cloudflare tunnel tokens and backup archives out of Git.

## Locate the deployment

| Item | Location |
|---|---|
| Published hostname | Your `daybook` subdomain in Cloudflare |
| Git checkout | `/opt/daybook/app` |
| Runtime | Node 24 at `/opt/daybook/node` and Caddy at `/opt/daybook/caddy` |
| Production data | `/var/lib/daybook/data` |
| Provider environment file | `/etc/daybook/daybook.env` |
| Local backup directory | `/var/backups/daybook` |
| Services | `daybook.service`, `daybook-origin.service`, `cloudflared.service` |
| Backup schedule | `daybook-backup.timer`, daily at 03:30 Asia/Singapore |

Cloudflare Access sits in front of an outbound tunnel. The tunnel reaches Caddy at `http://localhost:4317` over IPv4 or IPv6 loopback. Caddy accepts the configured public hostname and HTTPS browser origin and forwards to Daybook at `127.0.0.1:4318`. The tunnel validates Access tokens before forwarding. Xray continues to own the VPS public port 443.

## Publish or rebuild on a VPS

1. Use the provider console to confirm the VPS SSH host fingerprint, then connect with an authorized SSH key. Record the VPS address and team details in your own administration notes.
2. Install Node 24 for Linux from the [official Node releases](https://nodejs.org/en/download) and verify the distribution archive against its published SHA-256 checksum. Install Caddy from your trusted OS packages. Place the two executables at the paths in the table. If extracting Caddy from a distribution package on a shared VPS, install just the executable so a default Caddy service does not claim public ports.
3. Clone the repository into `/opt/daybook/app`. Check out the reviewed Git SHA in detached HEAD. Create the dedicated system account and private data directory on an empty host.

   ```bash
   install -d -m 0755 /opt/daybook /etc/daybook /opt/daybook/ops
   git clone https://github.com/snowshine0216/daybook-planner.git /opt/daybook/app
   git -C /opt/daybook/app checkout --detach 'REPLACE_WITH_REVIEWED_SHA'
   id daybook >/dev/null || useradd --system --user-group --no-create-home --home-dir /var/lib/daybook --shell /usr/sbin/nologin daybook
   install -d -m 0700 -o daybook -g daybook /var/lib/daybook /var/lib/daybook/data
   ```

4. Use the [checked-in service and proxy templates](../config/daybook-vps/). As root, create `/etc/daybook/origin.env` with `DAYBOOK_PUBLIC_HOST=daybook.example.com`, replacing the example with your hostname. Transfer any existing data using the migration steps below before starting the app.

   ```bash
   cd /opt/daybook/app
   install -m 0644 config/daybook-vps/Caddyfile /etc/daybook/Caddyfile
   install -m 0644 config/daybook-vps/daybook.service config/daybook-vps/daybook-origin.service /etc/systemd/system/
   systemd-analyze verify /etc/systemd/system/daybook.service /etc/systemd/system/daybook-origin.service
   systemctl daemon-reload
   systemctl enable --now daybook.service daybook-origin.service
   curl -fsS http://127.0.0.1:4318/api/health
   ss -ltnp '( sport = :4317 or sport = :4318 or sport = :443 )'
   ```

5. In Cloudflare Zero Trust, create the Daybook **Access application** for the exact public hostname, with no path restriction. Enable **One-time PIN** and attach an **Allow** policy for your exact email. In **Networking → Tunnels**, create a named tunnel, install its Linux connector on the VPS, and wait for **Healthy**. Enter the installation token only in the VPS terminal.
6. Add the **Published application** route for the `daybook` subdomain with service URL `http://localhost:4317`. Enable **Protect with Access**. Get **Team name** from Zero Trust **Settings → Team domain** and **Application Audience (AUD) Tag** from **Access controls → Applications → Daybook → Edit → Additional settings**. Cloudflare creates the DNS record when you add the route. [Cloudflare setup guide](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
7. Open the hostname in a private browser window. Confirm that the email-code prompt appears, then sign in and confirm that a known task and note are present. Test from Singapore and mainland China if you use both networks. Reachability from one network gives no assurance for the other.

## Update or roll back the app

Use the [publication gate](verification-gate.md) for Git changes. Preserve the previous SHA, run a backup, then fetch and switch to the approved SHA. Restart Daybook, start its origin service if needed, and check local health and authenticated browser access. The backup service runs the copy installed under `/opt/daybook/ops`. Reinstall its checked-in files using the steps below when backup code or units change.

```bash
git -C /opt/daybook/app rev-parse HEAD
systemctl start daybook-backup.service
git -C /opt/daybook/app fetch origin main
git -C /opt/daybook/app checkout --detach 'REPLACE_WITH_REVIEWED_SHA'
systemctl restart daybook.service
systemctl start daybook-origin.service
curl -fsS http://127.0.0.1:4318/api/health
```

To roll back an app update, check out the recorded previous SHA and repeat the service and health checks. Restore data separately if an update changed it incompatibly.

## Configure or rotate AI keys

As root, use a private terminal to edit `/etc/daybook/daybook.env`. Create it with mode `0600` if it is missing. The two variable names are `DEEPSEEK_API_KEY` and `DASHSCOPE_API_KEY`. The DashScope key covers both Qwen modes. Only set `DASHSCOPE_BASE_URL` if the DashScope account requires a different endpoint.

Restart Daybook and ensure the origin service is active. The status endpoint shows booleans and never prints the keys.

```bash
systemctl restart daybook.service
systemctl start daybook-origin.service
curl -fsS http://127.0.0.1:4318/api/llm/status
```

After approving a small paid test, send one short synthetic prompt to each provider through Daybook and check its trace. Use synthetic text for the test so no personal records are sent for verification.

## Migrate existing Mac data

1. Find the working directory of the Mac process listening on port `4317` with `lsof`. Use its effective `DAYBOOK_DATA_DIR` if set. Otherwise use that checkout’s `data/`.
2. Stop editing in the Mac app while making the cutover copy. From a trusted checkout, run `python3 scripts/daybook-backup.py create ~/path/to/daybook/data ~/daybook-transfer --keep 30`. Run `python3 scripts/daybook-backup.py verify <archive>`.
3. Transfer the archive over SCP into a private VPS directory. Follow the restore steps below. The archive includes collections, snapshots, trash and traces. SQLite lock files and temporary writes are recreated as needed.
4. Verify the restored files and check several known records after logging in. Use the hosted copy for new edits after cutover.

## Install, run and inspect backups

On the VPS, install these files from the reviewed Git checkout as root. The timer catches up after downtime. A failed job retries up to three times in a 30-minute window. The job only prunes its own timestamped archive files after publishing a verified replacement. A successful manual run counts toward the 30-archive limit.

```bash
cd /opt/daybook/app
install -d -m 0755 /opt/daybook/ops
install -d -m 0700 /var/backups/daybook
install -m 0644 scripts/daybook-backup.py /opt/daybook/ops/
install -m 0644 config/daybook-vps/daybook-backup.{service,timer} /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/daybook-backup.{service,timer}
systemctl daemon-reload
systemctl enable --now daybook-backup.timer
systemctl start daybook-backup.service
systemctl list-timers daybook-backup.timer
journalctl -u daybook-backup.service -n 30 --no-pager
```

Each archive has a SHA-256 manifest for its files. Backups cover the Daybook data directory. Recreate provider credentials and the tunnel from your private administration records. These archives reside on the same VPS disk, so copy a verified archive to an encrypted location under your control to recover from VPS loss. Copy it over SSH and rerun the verifier on the destination.

## Rehearse or restore

Run this as root. Replace the example filename with a trusted archive from your backup directory. First verify and unpack it in a private staging directory on the same filesystem as the production data.

```bash
set -e
archive='/var/backups/daybook/REPLACE_WITH_BACKUP_FILENAME'
python3 /opt/daybook/ops/daybook-backup.py verify "$archive"
stage=$(mktemp -d /var/lib/daybook/restore.XXXXXXXX)
tar --no-same-owner --no-same-permissions -xzf "$archive" -C "$stage"
find "$stage/data" -type f | wc -l
```

A rehearsal can end here. For an authorized production restore, check that the selected archive is the one you want and that no other restore is running. Keep the replaced production data as a rollback copy.

```bash
stamp=$(date -u +%Y%m%dT%H%M%SZ)
previous="/var/lib/daybook/data-before-restore-$stamp"
test ! -e "$previous"
systemctl stop daybook-backup.timer
systemctl stop daybook-backup.service
systemctl stop daybook-origin.service daybook.service
if test -d /var/lib/daybook/data; then
    mv -T /var/lib/daybook/data "$previous"
fi
chown -R daybook:daybook "$stage/data"
chmod 0700 "$stage/data"
mv -T "$stage/data" /var/lib/daybook/data
systemctl start daybook.service daybook-origin.service
curl -fsS http://127.0.0.1:4318/api/health
systemctl start daybook-backup.timer
```

If the restored copy fails, stop both app services, move the restored directory aside, put the saved pre-restore directory back at `/var/lib/daybook/data`, and start the app, origin and timer again. Verify the known records after signing in.

## Diagnose common failures

| Symptom | Check |
|---|---|
| Cloudflare 502 | Confirm the tunnel is Healthy and the route points to `http://localhost:4317`. Check `systemctl status daybook daybook-origin cloudflared` and local health on port 4318. |
| Sign-in asks for a Cloudflare account password | Edit the Access application and select **One-time PIN** as the login method. |
| Login works but the app returns 403 | Check **Protect with Access**, the AUD tag, and Caddy’s configured public hostname. Preserve the browser’s original host through the tunnel. |
| AI is unavailable | Check the key booleans, then check the trace for the provider’s response to a synthetic test. |
| Backup is stale | Check the timer’s next run and the backup unit’s journal. Fix the error and run the service manually. |
