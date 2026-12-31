export function semverParts(v: string): number[] {
  return v.replace(/^v/i, '').split('.').map((p) => parseInt(p, 10) || 0);
}

/** True when remote is strictly newer than installed (versionCode wins). */
export function isRemoteApkNewer(
  installedCode: number,
  remoteCode: number,
  installedVersion: string,
  remoteVersion: string,
): boolean {
  if (remoteCode > 0 && installedCode > 0 && remoteCode > installedCode) return true;
  if (remoteCode > 0 && installedCode > 0 && remoteCode < installedCode) return false;
  const a = semverParts(installedVersion);
  const b = semverParts(remoteVersion);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (b[i] ?? 0) - (a[i] ?? 0);
    if (diff > 0) return true;
    if (diff < 0) return false;
  }
  return false;
}