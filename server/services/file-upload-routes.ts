import type { Express } from "express";
import multer from "multer";
import path from "path";
import { randomUUID } from "crypto";
import { fileStorage } from "./file-storage";

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(process.cwd(), "uploads");
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || "52428800", 10); // 50MB default

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
});

export function registerFileUploadRoutes(app: Express): void {
  app.post("/api/uploads/request-url", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) {
        return res.status(400).json({ error: "Missing required field: name" });
      }

      const ext = path.extname(name);
      const fileName = `${randomUUID()}${ext}`;
      const objectPath = `/objects/uploads/${fileName}`;
      const uploadURL = `/api/uploads/file`;

      res.json({
        uploadURL,
        objectPath,
        metadata: { name, fileName },
      });
    } catch (error) {
      console.error("Error generating upload info:", error);
      res.status(500).json({ error: "Failed to generate upload info" });
    }
  });

  app.post("/api/uploads/file", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file provided" });
      }

      const objectPath = `/objects/uploads/${req.file.filename}`;

      const fs = await import("fs");
      const metaPath = `${req.file.path}.meta`;
      await fs.promises.writeFile(metaPath, JSON.stringify({
        originalName: req.file.originalname,
        contentType: req.file.mimetype,
        size: req.file.size,
        uploadedAt: new Date().toISOString(),
      }));

      res.json({
        objectPath,
        fileName: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        contentType: req.file.mimetype,
      });
    } catch (error) {
      console.error("Error uploading file:", error);
      res.status(500).json({ error: "Failed to upload file" });
    }
  });

  app.get("/objects/uploads/:objectId", async (req, res) => {
    try {
      await fileStorage.streamFile(req.params.objectId, res);
    } catch (error) {
      console.error("Error serving file:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to serve file" });
      }
    }
  });

  app.delete("/api/uploads/:objectId", async (req, res) => {
    try {
      const deleted = await fileStorage.deleteFile(req.params.objectId);
      if (deleted) {
        res.json({ message: "File deleted" });
      } else {
        res.status(404).json({ error: "File not found" });
      }
    } catch (error) {
      console.error("Error deleting file:", error);
      res.status(500).json({ error: "Failed to delete file" });
    }
  });
}
