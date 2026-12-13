export class ExportService {
  /**
   * Universal Web/Desktop downloader using standard browser Blob and download triggers.
   */
  static async exportFile(options: {
    filename: string;
    mimeType: string;
    data: string; // Base64 string or raw text (CSV/JSON/TXT)
    isBase64?: boolean;
    title?: string;
  }): Promise<void> {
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
