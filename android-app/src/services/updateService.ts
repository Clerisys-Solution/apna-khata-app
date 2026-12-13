import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '1.0.0';

export interface AppUpdateInfo {
  hasUpdate: boolean;
  latestVersion: string;
  downloadUrl: string;
  releaseNotes?: string;
}

export class UpdateService {
  private static GITHUB_REPO = 'Clerisys-Solution/apna-khata-release';

  static getCurrentVersion(): string {
    return APP_VERSION;
  }

  static async checkForUpdate(): Promise<AppUpdateInfo | null> {
    if (!Capacitor.isNativePlatform() && typeof navigator !== 'undefined' && !navigator.onLine) {
      return null;
    }

    try {
      const response = await fetch(
        `https://api.github.com/repos/${this.GITHUB_REPO}/releases/latest`,
        { headers: { Accept: 'application/vnd.github+json' } }
      );
      if (!response.ok) return null;

      const release = await response.json();
      const latestTag = String(release.tag_name || '').replace(/^v/i, '').trim();
      if (!latestTag) return null;

      const apkAsset = Array.isArray(release.assets)
        ? release.assets.find((a: any) => String(a.name || '').toLowerCase().endsWith('.apk'))
        : null;

      return {
        hasUpdate: this.compareSemver(latestTag, APP_VERSION) > 0,
        latestVersion: latestTag,
        downloadUrl: apkAsset?.browser_download_url || release.html_url || '',
        releaseNotes: release.body || undefined,
      };
    } catch {
      return null;
    }
  }

  private static compareSemver(a: string, b: string): number {
    const pa = a.split('.').map(n => parseInt(n, 10) || 0);
    const pb = b.split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }
}

