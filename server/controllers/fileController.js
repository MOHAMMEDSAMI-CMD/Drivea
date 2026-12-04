

import { sql } from "../config/db.js";
import path from "path";
import crypto from "crypto";

import {
    getSignedFileUrl,
    uploadToStorage
} from "../utils/s3Helper.js";

import {
    adjustUserStorage,
    cleanupShareLinks,
    permanentDeleteFileRecord
} from "../services/storageService.js";


// Sorting options
const SORT_MAP = {
    name_asc: "name ASC",
    name_desc: "name DESC",
    date_asc: "created_at ASC",
    date_desc: "created_at DESC",
    size_asc: "size ASC",
    size_desc: "size DESC"
};


// Helper: Normalize folder ID
const normalizeFolderId = (folderId) => {
    if (
        !folderId ||
        folderId === "null" ||
        folderId === "root"
    ) {
        return null;
    }

    return folderId;
};


// Upload file(s)
// POST /api/files/upload
export const uploadFiles = async (req, res) => {
    try {
        if (!req.files?.length) {
            return res.status(400).json({
                error: "No files uploaded."
            });
        }

        const folderId = req.body.folder_id || req.body.folderId;
        const targetFolderId = normalizeFolderId(folderId);

        // Verify target folder belongs to current user
        if (targetFolderId) {
            const [folder] = await sql`
                SELECT id
                FROM folders
                WHERE id = ${targetFolderId}
                AND owner_id = ${req.user.id}
                AND is_trashed = false
            `;

            if (!folder) {
                return res.status(404).json({
                    error: "Target folder not found."
                });
            }
        }

        // Calculate total upload size
        const totalNewBytes = req.files.reduce(
            (acc, file) => acc + file.size,
            0
        );

        const currentStorage = Number(req.user.storage_used || 0);
        const storageLimit = Number(req.user.storage_limit || 0);

        if (currentStorage + totalNewBytes > storageLimit) {
            const limitGb = (
                storageLimit / (1024 * 1024 * 1024)
            ).toFixed(1);

            return res.status(400).json({
                error: `Upload exceeds storage quota limit of ${limitGb} GB.`
            });
        }

        // Upload files to storage and save records
        const createdFiles = await Promise.all(
            req.files.map(async (multerFile) => {
                const fileExt = path.extname(multerFile.originalname);

                const randomString = crypto
                    .randomBytes(8)
                    .toString("hex");

                const s3Key = `users/${req.user.id}/${Date.now()}_${randomString}${fileExt}`;

                // Upload to S3-compatible storage
                await uploadToStorage(
                    multerFile.buffer,
                    s3Key,
                    multerFile.mimetype
                );

                // Save file details in database
                const [row] = await sql`
                    INSERT INTO files (
                        name,
                        original_name,
                        mime_type,
                        size,
                        s3_key,
                        folder_id,
                        owner_id
                    )
                    VALUES (
                        ${multerFile.originalname},
                        ${multerFile.originalname},
                        ${multerFile.mimetype},
                        ${multerFile.size},
                        ${s3Key},
                        ${targetFolderId},
                        ${req.user.id}
                    )
                    RETURNING *
                `;

                return row;
            })
        );

        // Update user's storage usage
        const updatedStorage = await adjustUserStorage(
            req.user.id,
            totalNewBytes
        );

        return res.status(201).json({
            message: "Files uploaded successfully.",
            files: createdFiles,
            storage_used: updatedStorage
        });

    } catch (error) {
        console.error("Upload Files Error:", error);

        return res.status(500).json({
            error: error.message || "File upload failed."
        });
    }
};


// Get files in folder
// GET /api/files
export const getFiles = async (req, res) => {
    try {
        const {
            folder,
            folder_id,
            search = "",
            sort = "name_asc",
            page = 1,
            limit = 50
        } = req.query;

        const pageNum = Math.max(
            1,
            parseInt(page, 10) || 1
        );

        const limitNum = Math.min(
            100,
            Math.max(1, parseInt(limit, 10) || 50)
        );

        const offset = (pageNum - 1) * limitNum;

        const orderBy = SORT_MAP[sort] || SORT_MAP.name_asc;

        const targetFolder = folder_id ?? folder;
        const targetFolderId = normalizeFolderId(targetFolder);

        const searchTerm = search.trim();
        const isSearch = Boolean(searchTerm);
        const pattern = `%${searchTerm}%`;

        const [rows, countRows] = await Promise.all([
            sql`
                SELECT *
                FROM files
                WHERE owner_id = ${req.user.id}
                AND is_trashed = false
                AND (
                    (
                        ${isSearch}::boolean = true
                        AND name ILIKE ${pattern}
                    )
                    OR
                    (
                        ${isSearch}::boolean = false
                        AND folder_id IS NOT DISTINCT FROM ${targetFolderId}
                    )
                )
                ORDER BY ${sql.unsafe(orderBy)}
                LIMIT ${limitNum}
                OFFSET ${offset}
            `,

            sql`
                SELECT COUNT(*)::int AS total
                FROM files
                WHERE owner_id = ${req.user.id}
                AND is_trashed = false
                AND (
                    (
                        ${isSearch}::boolean = true
                        AND name ILIKE ${pattern}
                    )
                    OR
                    (
                        ${isSearch}::boolean = false
                        AND folder_id IS NOT DISTINCT FROM ${targetFolderId}
                    )
                )
            `
        ]);

        const totalFiles = Number(countRows[0]?.total || 0);

        return res.status(200).json({
            files: rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                totalFiles,
                totalPages: Math.ceil(totalFiles / limitNum)
            }
        });

    } catch (error) {
        console.error("Get Files Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to fetch files."
        });
    }
};


// Get presigned preview/download URL
// GET /api/files/:id/preview
export const getFilePreviewUrl = async (req, res) => {
    try {
        const [file] = await sql`
            SELECT *
            FROM files
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found."
            });
        }

        const downloadUrl = await getSignedFileUrl(file.s3_key);

        return res.status(200).json({
            url: downloadUrl,
            file
        });

    } catch (error) {
        console.error("File Preview Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to preview file."
        });
    }
};


// Rename file
// PATCH /api/files/:id/rename
export const renameFile = async (req, res) => {
    try {
        const { name } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({
                error: "File name is required."
            });
        }

        const [file] = await sql`
            UPDATE files
            SET
                name = ${name.trim()},
                updated_at = NOW()
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
            RETURNING *
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found."
            });
        }

        return res.status(200).json({
            file
        });

    } catch (error) {
        console.error("Rename File Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to rename file."
        });
    }
};


// Move file to different folder
// PATCH /api/files/:id/move
export const moveFile = async (req, res) => {
    try {
        const targetFolder =
            req.body.target_folder ?? req.body.targetFolder;

        const targetFolderId = normalizeFolderId(targetFolder);

        // Verify destination folder
        if (targetFolderId) {
            const [destFolder] = await sql`
                SELECT id
                FROM folders
                WHERE id = ${targetFolderId}
                AND owner_id = ${req.user.id}
                AND is_trashed = false
            `;

            if (!destFolder) {
                return res.status(404).json({
                    error: "Destination folder not found."
                });
            }
        }

        const [file] = await sql`
            UPDATE files
            SET
                folder_id = ${targetFolderId},
                updated_at = NOW()
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
            RETURNING *
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found."
            });
        }

        return res.status(200).json({
            message: "File moved successfully.",
            file
        });

    } catch (error) {
        console.error("Move File Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to move file."
        });
    }
};


// Soft delete file
// DELETE /api/files/:id
export const softDeleteFile = async (req, res) => {
    try {
        const [file] = await sql`
            UPDATE files
            SET
                is_trashed = true,
                trashed_at = NOW(),
                updated_at = NOW()
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
            RETURNING *
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found."
            });
        }

        await cleanupShareLinks([file.id], []);

        return res.status(200).json({
            message: "File moved to Trash."
        });

    } catch (error) {
        console.error("Soft Delete File Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to delete file."
        });
    }
};


// Restore file from Trash
// POST /api/files/:id/restore
export const restoreFile = async (req, res) => {
    try {
        const [file] = await sql`
            UPDATE files
            SET
                is_trashed = false,
                trashed_at = NULL,
                updated_at = NOW()
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = true
            RETURNING id
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found in Trash."
            });
        }

        return res.status(200).json({
            message: "File restored from Trash."
        });

    } catch (error) {
        console.error("Restore File Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to restore file."
        });
    }
};


// Permanently delete file
// DELETE /api/files/:id/permanent
export const permanentDeleteFile = async (req, res) => {
    try {
        const [file] = await sql`
            SELECT *
            FROM files
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
        `;

        if (!file) {
            return res.status(404).json({
                error: "File not found."
            });
        }

        await permanentDeleteFileRecord(file, req.user.id);

        return res.status(200).json({
            message: "File permanently deleted."
        });

    } catch (error) {
        console.error("Permanent Delete File Error:", error);

        return res.status(500).json({
            error: error.message || "Unable to permanently delete file."
        });
    }
};
