import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Request, Response } from "express";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), "uploads");

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

export class FileStorageService {
  constructor() {
    ensureUploadDir();
  }

  getUploadDir(): string {
    return UPLOAD_DIR;
  }

  async saveFile(buffer: Buffer, originalName: string, contentType?: string): Promise<{ objectPath: string; fileName: string }> {
    ensureUploadDir();
    const ext = path.extname(originalName);
    const fileName = `${randomUUID()}${ext}`;
    const filePath = path.join(UPLOAD_DIR, fileName);
    
    await fs.promises.writeFile(filePath, buffer);

    if (contentType) {
      const metaPath = `${filePath}.meta`;
      await fs.promises.writeFile(metaPath, JSON.stringify({ originalName, contentType, uploadedAt: new Date().toISOString() }));
    }

    return {
      objectPath: `/objects/uploads/${fileName}`,
      fileName,
    };
  }

  async getFile(objectId: string): Promise<{ filePath: string; contentType: string; originalName: string } | null> {
    const sanitized = path.basename(objectId);
    const filePath = path.join(UPLOAD_DIR, sanitized);

    if (!fs.existsSync(filePath)) {
      return null;
    }

    let contentType = "application/octet-stream";
    let originalName = sanitized;

    const metaPath = `${filePath}.meta`;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(await fs.promises.readFile(metaPath, "utf-8"));
        contentType = meta.contentType || contentType;
        originalName = meta.originalName || originalName;
      } catch {}
    } else {
      const ext = path.extname(sanitized).toLowerCase();
      const mimeMap: Record<string, string> = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
        ".doc": "application/msword",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls": "application/vnd.ms-excel",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".csv": "text/csv",
        ".txt": "text/plain",
        ".json": "application/json",
        ".zip": "application/zip",
      };
      contentType = mimeMap[ext] || contentType;
    }

    return { filePath, contentType, originalName };
  }

  async deleteFile(objectId: string): Promise<boolean> {
    const sanitized = path.basename(objectId);
    const filePath = path.join(UPLOAD_DIR, sanitized);
    const metaPath = `${filePath}.meta`;

    try {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
      if (fs.existsSync(metaPath)) {
        await fs.promises.unlink(metaPath);
      }
      return true;
    } catch {
      return false;
    }
  }

  async streamFile(objectId: string, res: Response): Promise<void> {
    const file = await this.getFile(objectId);
    if (!file) {
      res.status(404).json({ error: "File not found" });
      return;
    }

    const stat = await fs.promises.stat(file.filePath);
    res.set({
      "Content-Type": file.contentType,
      "Content-Length": stat.size.toString(),
      "Content-Disposition": `inline; filename="${file.originalName}"`,
      "Cache-Control": "public, max-age=3600",
    });

    const stream = fs.createReadStream(file.filePath);
    stream.on("error", (err) => {
      console.error("Stream error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error streaming file" });
      }
    });
    stream.pipe(res);
  }
}

export const fileStorage = new FileStorageService();
