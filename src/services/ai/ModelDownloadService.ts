/**
 * ModelDownloadService — manages Gemma GGUF download to device storage.
 *
 * Mirrors the model download flow from iOS ChatbotViewController's
 * model preparation logic, adapted for Android/react-native-fs.
 */

import RNFS from 'react-native-fs';
import {GEMMA_MODEL_CONFIG, type ModelStatus} from './LocalModelEngine';

// Store model in app's documents directory (persistent across app launches)
export const MODEL_DIR = `${RNFS.DocumentDirectoryPath}/models`;
export const MODEL_PATH = `${MODEL_DIR}/${GEMMA_MODEL_CONFIG.filename}`;

export type DownloadProgress = {
  bytesDownloaded: number;
  totalBytes: number;
  percent: number;
};

type ProgressCallback = (progress: DownloadProgress) => void;
type StatusCallback = (status: ModelStatus) => void;

// ── Download Service (singleton) ──────────────────────────────────────────
class ModelDownloadService {
  private downloadJob: RNFS.DownloadResult | null = null;
  private progressCb: ProgressCallback | null = null;
  private statusCb: StatusCallback | null = null;

  onProgress(cb: ProgressCallback) {
    this.progressCb = cb;
  }

  onStatusChange(cb: StatusCallback) {
    this.statusCb = cb;
  }

  private notifyStatus(s: ModelStatus) {
    this.statusCb?.(s);
  }

  /** Check if model is already downloaded */
  async isModelDownloaded(): Promise<boolean> {
    try {
      const exists = await RNFS.exists(MODEL_PATH);
      if (!exists) return false;
      const stat = await RNFS.stat(MODEL_PATH);
      // Validate file size (must be at least 1GB to be a valid GGUF)
      return stat.size > 1_000_000_000;
    } catch {
      return false;
    }
  }

  /** Get current model status */
  async getStatus(): Promise<ModelStatus> {
    return (await this.isModelDownloaded()) ? 'ready' : 'not_downloaded';
  }

  /** Start downloading Gemma GGUF model */
  async download(): Promise<string> {
    // Ensure model dir exists
    await RNFS.mkdir(MODEL_DIR);

    this.notifyStatus('downloading');

    const jobId = Date.now();

    return new Promise((resolve, reject) => {
      const download = RNFS.downloadFile({
        fromUrl: GEMMA_MODEL_CONFIG.downloadUrl,
        toFile: MODEL_PATH,
        jobId,
        background: true,
        discretionary: false,
        cacheable: false,
        progress: (res) => {
          const percent = res.contentLength > 0
            ? Math.round((res.bytesWritten / res.contentLength) * 100)
            : 0;
          this.progressCb?.({
            bytesDownloaded: res.bytesWritten,
            totalBytes: res.contentLength,
            percent,
          });
        },
      });

      download.promise
        .then(async (result) => {
          if (result.statusCode === 200) {
            this.notifyStatus('ready');
            resolve(MODEL_PATH);
          } else {
            await RNFS.unlink(MODEL_PATH).catch(() => {});
            this.notifyStatus('error');
            reject(new Error(`Download failed: HTTP ${result.statusCode}`));
          }
        })
        .catch(async (err) => {
          await RNFS.unlink(MODEL_PATH).catch(() => {});
          this.notifyStatus('not_downloaded');
          reject(err);
        });
    });
  }

  /** Cancel any in-progress download */
  async cancelDownload(): Promise<void> {
    // RNFS doesn't expose a direct cancel by jobId in this pattern,
    // but we can delete the partial file
    try {
      await RNFS.unlink(MODEL_PATH).catch(() => {});
    } catch {}
    this.notifyStatus('not_downloaded');
  }

  /** Delete downloaded model to free space */
  async deleteModel(): Promise<void> {
    await RNFS.unlink(MODEL_PATH).catch(() => {});
    this.notifyStatus('not_downloaded');
  }

  /** Format bytes to human-readable string */
  static formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
}

export const modelDownloadService = new ModelDownloadService();
