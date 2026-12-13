import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';

export class ExportService {
  private static APP_FOLDER = 'Apna Khata';

  /**
   * Universal downloader: Automatically handles Native Android Documents/Apna Khata folder
   * and falls back to browser standard Blob download.
   */
  static async exportFile(options: {
    filename: string;
    mimeType: string;
    data: string; // Base64 string or raw text (CSV/JSON/TXT)
    isBase64?: boolean;
    title?: string;
  }): Promise<void> {
    const isNative = Capacitor.isNativePlatform();

    if (isNative) {
      // 1. Explicitly check / request storage permissions on Android
      try {
        const checkPerms = await Filesystem.checkPermissions();
        if (checkPerms.publicStorage !== 'granted') {
          const req = await Filesystem.requestPermissions();
          if (req.publicStorage !== 'granted') {
            console.warn('Storage permission not granted, will attempt Scoped Storage fallback.');
          }
        }
      } catch (permErr) {
        console.warn('Permission query not supported on this platform version:', permErr);
      }

      try {
        // 2. Ensure 'Apna Khata' (and any subfolder) exists in Documents directory
        const folderPath = options.filename.includes('/')
          ? `${this.APP_FOLDER}/${options.filename.substring(0, options.filename.lastIndexOf('/'))}`
          : this.APP_FOLDER;

        try {
          await Filesystem.mkdir({
            path: folderPath,
            directory: Directory.Documents,
            recursive: true,
          });
        } catch {
          // Folder already exists or access granted
        }

        const relativeFilePath = `${this.APP_FOLDER}/${options.filename}`;
        const rawData = options.isBase64
          ? options.data.replace(/^data:.*?;base64,/, '')
          : options.data;

        // 3. Write file directly to Documents/Apna Khata/
        const writeResult = await Filesystem.writeFile({
          path: relativeFilePath,
          data: rawData,
          directory: Directory.Documents,
          encoding: options.isBase64 ? undefined : Encoding.UTF8,
          recursive: true,
        });

        const justName = options.filename.split('/').pop() || options.filename;

        // 4. Immediately launch Android native share sheet / viewer
        if (await Share.canShare().then(r => r.value).catch(() => false)) {
          await Share.share({
            title: options.title || 'Apna Khata Export',
            text: `Report exported: ${justName}`,
            url: writeResult.uri,
            dialogTitle: `Open or Share ${justName}`,
          });
        } else {
          alert(`File saved successfully to Documents/Apna Khata/${options.filename}`);
        }
      } catch (err: any) {
        console.warn('Native Documents save failed (Scoped Storage limitation), triggering Cache fallback:', err);
        // Robust secondary fallback to Directory.Cache (works reliably in Android 13+)
        try {
          const rawData = options.isBase64
            ? options.data.replace(/^data:.*?;base64,/, '')
            : options.data;
          const cleanFilename = options.filename.split('/').pop() || options.filename;
          const cacheResult = await Filesystem.writeFile({
            path: cleanFilename,
            data: rawData,
            directory: Directory.Cache,
            encoding: options.isBase64 ? undefined : Encoding.UTF8,
          });

          if (await Share.canShare().then(r => r.value).catch(() => false)) {
            await Share.share({
              title: options.title || 'Apna Khata Export',
              text: `Report exported: ${cleanFilename}`,
              url: cacheResult.uri,
              dialogTitle: `Open or Share ${cleanFilename}`,
            });
          } else {
            alert(`File saved to cache: ${cleanFilename}`);
          }
        } catch (fallbackErr: any) {
          console.error('File export failed completely:', fallbackErr);
          alert(`Failed to export file: ${fallbackErr?.message || 'Storage permission denied or storage is full.'}`);
        }
      }
    } else {
      // Browser fallback (Web & Development)
      const blob = options.isBase64
        ? this.base64ToBlob(options.data, options.mimeType)
        : new Blob([options.data], { type: options.mimeType });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const downloadName = options.filename.split('/').pop() || options.filename;
      link.setAttribute('download', downloadName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }

  private static base64ToBlob(base64: string, mimeType: string): Blob {
    const cleanBase64 = base64.replace(/^data:.*?;base64,/, '');
    const byteCharacters = atob(cleanBase64);
    const byteArrays: Uint8Array[] = [];

    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
      const slice = byteCharacters.slice(offset, offset + 512);
      const byteNumbers = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        byteNumbers[i] = slice.charCodeAt(i);
      }
      byteArrays.push(new Uint8Array(byteNumbers));
    }

    return new Blob(byteArrays as any, { type: mimeType });
  }
}
