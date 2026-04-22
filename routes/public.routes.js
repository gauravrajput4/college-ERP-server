import { Router } from "express";
import { getGallery, getNotices, submitContact, submitEnquiry } from "../controllers/public.controller.js";

const router = Router();

router.get("/notices", getNotices);
router.get("/gallery", getGallery);
router.post("/enquiry", submitEnquiry);
router.post("/contact", submitContact);

export default router;
