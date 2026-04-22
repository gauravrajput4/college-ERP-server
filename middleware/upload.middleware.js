import multer from "multer";
import cloudinary from "../config/cloudinary.js";

const storage = multer.memoryStorage();
const multerUpload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "auto" },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      },
    );
    stream.end(buffer);
  });

export const uploadMiddleware = (fieldName = "file", folder = "bjp-memorial") => [
  multerUpload.single(fieldName),
  async (req, res, next) => {
    if (!req.file) return next();
    try {
      const result = await uploadToCloudinary(req.file.buffer, folder);
      req.fileUrl = result.secure_url;
      req.filePublicId = result.public_id;
      return next();
    } catch (error) {
      return next(error);
    }
  },
];
