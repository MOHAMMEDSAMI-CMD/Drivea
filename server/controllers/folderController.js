





import { sql } from "../config/db.js";

import {
    permanentDeleteFolderHierarchy,
    restoreFolderHierarchy,
    softDeleteFolderHierarchy
} from "../services/storageService.js";

// Normalize parent folder ID
const normalizeParentId = (id) => {
    if (!id || id === "null" || id === "root") {
        return null;
    }
    return id;
};

// POST /api/folders
export const createFolder = async (req, res) => {
    try {
        const { name } = req.body;
        const targetParent = normalizeParentId(
            req.body.parent_id ?? req.body.parent
        );

        if (!name?.trim()) {
            return res.status(400).json({
                error: "Folder name is required."
            });
        }

        let folderPath = [];

        if (targetParent) {
            const [parentFolder] = await sql`
                SELECT id, path
                FROM folders
                WHERE id = ${targetParent}
                AND owner_id = ${req.user.id}
                AND is_trashed = false
            `;

            if (!parentFolder) {
                return res.status(404).json({
                    error: "Parent folder not found."
                });
            }

            folderPath = [
                ...(parentFolder.path || []),
                parentFolder.id
            ];
        }

        // Check duplicate folder
        const [existing] = await sql`
            SELECT id
            FROM folders
            WHERE name = ${name.trim()}
            AND parent_id IS NOT DISTINCT FROM ${targetParent}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
        `;

        if (existing) {
            return res.status(400).json({
                error: "A folder with this name already exists here."
            });
        }

        // Create folder
        const [folder] = await sql`
            INSERT INTO folders (
                name,
                parent_id,
                owner_id,
                path
            )
            VALUES (
                ${name.trim()},
                ${targetParent},
                ${req.user.id},
                ${folderPath}
            )
            RETURNING *
        `;

        return res.status(201).json({
            message: "Folder created successfully.",
            folder
        });

    } catch (error) {
        console.error("Create folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// GET /api/folders
export const getFolders = async (req, res) => {
    try {
        const parent = req.query.parent_id ?? req.query.parent;
        const parentId = normalizeParentId(parent);

        const folders = await sql`
            SELECT *
            FROM folders
            WHERE owner_id = ${req.user.id}
            AND parent_id IS NOT DISTINCT FROM ${parentId}
            AND is_trashed = false
            ORDER BY name ASC
        `;

        return res.status(200).json({ folders });

    } catch (error) {
        console.error("Get folders error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// GET /api/folders/:id
export const getFolderDetails = async (req, res) => {
    try {
        const [folder] = await sql`
            SELECT *
            FROM folders
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found."
            });
        }

        const ancestorIds = folder.path || [];

        const ancestors = ancestorIds.length
            ? await sql`
                SELECT id, name
                FROM folders
                WHERE id = ANY(${ancestorIds}::uuid[])
                AND owner_id = ${req.user.id}
            `
            : [];

        const ancestorMap = new Map(
            ancestors.map((a) => [a.id, a.name])
        );

        const breadcrumbs = [
            { id: null, name: "My Drive" },
            ...ancestorIds.map((id) => ({
                id,
                name: ancestorMap.get(id) ?? ""
            })),
            { id: folder.id, name: folder.name }
        ];

        return res.status(200).json({
            folder,
            breadcrumbs
        });

    } catch (error) {
        console.error("Folder details error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// PATCH /api/folders/:id/rename
export const renameFolder = async (req, res) => {
    try {
        const { name } = req.body;

        if (!name?.trim()) {
            return res.status(400).json({
                error: "Folder name is required."
            });
        }

        const [folder] = await sql`
            UPDATE folders
            SET name = ${name.trim()},
                updated_at = NOW()
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
            RETURNING *
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found."
            });
        }

        return res.status(200).json({ folder });

    } catch (error) {
        console.error("Rename folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// PATCH /api/folders/:id/move
export const moveFolder = async (req, res) => {
    try {
        const folderId = req.params.id;

        const targetParent = normalizeParentId(
            req.body.target_parent ?? req.body.targetParent
        );

        if (targetParent === folderId) {
            return res.status(400).json({
                error: "Cannot move folder into itself."
            });
        }

        const [folder] = await sql`
            SELECT *
            FROM folders
            WHERE id = ${folderId}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found."
            });
        }

        let newPath = [];

        if (targetParent) {
            const [targetFolder] = await sql`
                SELECT *
                FROM folders
                WHERE id = ${targetParent}
                AND owner_id = ${req.user.id}
                AND is_trashed = false
            `;

            if (!targetFolder) {
                return res.status(404).json({
                    error: "Target folder not found."
                });
            }

            const targetPath = targetFolder.path || [];

            if (
                targetFolder.id === folderId ||
                targetPath.includes(folderId)
            ) {
                return res.status(400).json({
                    error: "Cannot move folder into one of its subfolders."
                });
            }

            newPath = [...targetPath, targetFolder.id];
        }

        // Find descendants before updating paths
        const descendants = await sql`
            SELECT id, path
            FROM folders
            WHERE ${folderId}::text = ANY(path::text[])
            AND owner_id = ${req.user.id}
        `;

        // Update moved folder
        await sql`
            UPDATE folders
            SET parent_id = ${targetParent},
                path = ${newPath},
                updated_at = NOW()
            WHERE id = ${folderId}
            AND owner_id = ${req.user.id}
        `;

        // Update descendant paths
        for (const desc of descendants) {
            const folderIndex = desc.path.findIndex(
                (id) => id === folderId
            );

            const subPath = desc.path.slice(folderIndex + 1);

            const updatedPath = [
                ...newPath,
                folderId,
                ...subPath
            ];

            await sql`
                UPDATE folders
                SET path = ${updatedPath},
                    updated_at = NOW()
                WHERE id = ${desc.id}
                AND owner_id = ${req.user.id}
            `;
        }

        const [updated] = await sql`
            SELECT *
            FROM folders
            WHERE id = ${folderId}
            AND owner_id = ${req.user.id}
        `;

        return res.status(200).json({
            folder: updated
        });

    } catch (error) {
        console.error("Move folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// DELETE /api/folders/:id
export const softDeleteFolder = async (req, res) => {
    try {
        const [folder] = await sql`
            SELECT id
            FROM folders
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = false
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found."
            });
        }

        await softDeleteFolderHierarchy(folder.id, req.user.id);

        return res.status(200).json({
            message: "Folder moved to trash."
        });

    } catch (error) {
        console.error("Soft delete folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// POST /api/folders/:id/restore
export const restoreFolder = async (req, res) => {
    try {
        const [folder] = await sql`
            SELECT id
            FROM folders
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = true
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found in Trash."
            });
        }

        await restoreFolderHierarchy(folder.id, req.user.id);

        return res.status(200).json({
            message: "Folder restored from Trash."
        });

    } catch (error) {
        console.error("Restore folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};


// DELETE /api/folders/:id/permanent
export const permanentDeleteFolder = async (req, res) => {
    try {
        const [folder] = await sql`
            SELECT id
            FROM folders
            WHERE id = ${req.params.id}
            AND owner_id = ${req.user.id}
            AND is_trashed = true
        `;

        if (!folder) {
            return res.status(404).json({
                error: "Folder not found."
            });
        }

        await permanentDeleteFolderHierarchy(
            folder.id,
            req.user.id
        );

        return res.status(200).json({
            message: "Folder permanently deleted."
        });

    } catch (error) {
        console.error("Permanent delete folder error:", error);

        return res.status(500).json({
            error: error.message
        });
    }
};
