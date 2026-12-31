# PHPUnit worker scripts

Scripts in this directory are spawned as **separate PHP processes** (see `parallel_confirm.php`).

| File | Used by |
|------|---------|
| `parallel_confirm.php` | Gateway fee parallel confirm tests |
| `deploy/qa/concurrent_cheque_clear_worker.php` | `ConcurrentChequeClearTest` (not under `tests/artifacts/` — blocked on some Windows hosts) |

Override path with `ODAY_CONCURRENT_WORKER` when needed.

**Note (Windows):** Some security tools block creating files named `concurrent_clear_worker.php`. The canonical filename is `concurrent_cheque_clear_worker.php`.