# Scoped native App data generations

Bites the Dust keeps the original Android serial/package/user TargetKey, shared Store, Sessions and Effect Ledger. A new Store, page reload or recipe UUID does not prove isolation. Scope records the actual host/user grant; a JSON scope cannot create permission. General GER requests may carry `scope`; project Goals keep their existing scoped Recipe contract. Scope applies to candidate admission and the write-time target/signing check. An empty intent list is read-only capability admission, not a promise that arbitrary page JavaScript cannot write.

## Authorized Debug rebuild

Use the existing Action/Journey route with `{"type":"data-reset"}`, `--authorization-file <scope.json>`, `--store <original shared SQLite>` and the normal explicit serial/package/test-environment/output arguments. The scope must include `data-reset`, the exact user and signing hash, and `dataDomain: "app-user-data"`. This permanently clears that App user's native data; it is not a page reset or a backup operation. Preserve any backups the task actually requires before invoking it. No new Store may be substituted to avoid an old effect.

The production path verifies ADB/device, current Android user, installed package/signing identity and `run-as` data root/UID/inode. It fences the target in a SQLite transaction before force-stopping the App. It checks all processes under that App UID, requires exact `pm clear --user` Success, rechecks absence of writers and observable removal of files/databases/shared_prefs/app_webview, then writes and rereads an owned marker in the native data root. The generation digest includes those reread native facts and marker. Marker creation alone cannot register a rebuild. Same-UID shared packages are unsupported: a surviving secondary/shared writer refuses clear.

Rebuild phases go to existing Journey Evidence; native proof also persists in the original Store. Failure/interruption after fencing leaves the resource rebuilding and writes blocked. A retry performs a fresh authorized native clear; it cannot manufacture completion from JSON. All rebuild metadata history is retained. Only verified local proof objects from this implementation can finalize a resource or bind a new Session.

## Continuous GER execution

Scoped Debug Actions carrying the original Store verify native resource identity before dispatch and pin it for that execution context. A new Goal on a rebuilt target needs its granted scope and a fresh native snapshot matching the registered resource. Dispatch rechecks the marker/root/UID/signing identity before binding the action; normal PID/Document changes still use explicit new execution bindings. Sessions/Effects persist their resource generation. Pending effects belonging to the verified current generation block dependent work; older effects remain visible in `historicalPendingEffects`, unchanged and unsettled. New observations cannot settle an older generation's effect. Receipt maintenance also remains generation-specific. Existing Sessions cannot silently switch generations on resume.

### Identity mismatch and continuity

The current digest includes the complete native `stat -c %d:%i` value: filesystem device number and inode, as well as the target, signing identity, data root, UID and marker. A changed device number therefore refuses a registered snapshot even when the inode component and marker still match. The same facts also bind legacy Sessions that use `nativeIdentity` without a registered rebuild.

This refusal means continuity has not been established. It does not prove that data was cleared or replaced. Linux supports [dynamic device numbering](https://docs.kernel.org/admin-guide/devices.html); that general fact does not establish what happened on a particular device. An equal inode number and copied marker cannot distinguish the original data from another filesystem with those values. Do not remove the device field, rewrite the registration/marker or automatically adopt a new identity to make a pending task proceed.

When investigating a mismatch, preserve the original proof, Session, Effects and Store. Compare trusted historical and current native evidence when available; current mount information alone cannot reconstruct a missing historical baseline. Without continuity proof, use a separately authorized, demonstrably independent test target, or the existing genuinely authorized native rebuild path with required data preservation and the original Store. Neither route settles older Unknown effects. Ordinary independent diagnosis and source work can continue.

Historical receipt recovery has a separate purpose. A stopped/expired Session's `reconcile` may read its original bound terminal proof without treating the current Android data root as the original one. It verifies the attempt/context/contract and existing owner/generation fences, does not dispatch an action, and leaves the Goal halted. Missing native identity in a legacy Session still blocks new completion observations; it does not erase an otherwise valid original receipt. See [reconciliation rules](GAMEPLAY.md#未决操作与恢复).

## 数据重建与旧记录

第一次真正执行原生数据重建时，Store 才从 schema 2 升至 3。先让所有写入者关闭后保留数据库及相关文件，或使用 SQLite 备份 API。只复制使用中的主文件可能漏掉 WAL 数据。

升级后不要让 3.0.3 写入同一 Store 或恢复新会话。保留旧记录和未决动作，不能靠降级、还原旧备份或更换 Store 结清未知结果。新一代数据只证明本次重建的边界，未证明外部账号或云数据已隔离。[4.0 原始记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/CLOSEOUT_4_0.md#数据重建与旧记录)

## Store compatibility and limits

Stores remain schema 2 until the first genuine rebuild begins. That transaction adds resource metadata and switches `user_version` to 3. Bites the Dust opens both versions. Stable 3.0.3 refuses schema 3; already-open legacy connections are also fenced by SQLite lease triggers. This is intentional: an older Runtime must not reacquire a lease over new data while ignoring retained Unknown. Do not downgrade the schema or copy effects into a new Store. Preserve a SQLite-consistent local backup before first use; restoring one after new experiments is not a supported merge/recovery strategy.

The package signature field is Android's PackageSignatures short hash, not certificate SHA-256. APK/certificate provenance should be recorded separately for real trials. `run-as` and observable native data paths are required; a non-debuggable App or opaque profile cannot claim this reset proof. This path does not establish isolation of external accounts, another package, shared external storage, cloud data or Android users outside the scope. A new data generation does not retroactively prove an old action succeeded, failed or never happened.
