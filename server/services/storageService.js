// import { deleteFromStorage, deleteMultipleFromStorage } from "../utils/s3Helper.js";

// // Get all documendant folder IDs for a given folder including the root folder ID itself.
// export const getFolderHierarchyIds = async (folderId, ownerId) => {
//     const descendants = await sql`SELECT id FROM folders WHERE ${folderId} = 
//     ANY(path::text[]) AND owner_id = ${ownerId}`;
//     return [folderId, ...descendants.map((f)=> f.id)]
// }

// // Adjust user storage quota
// export const adjustUserStorage = async (userId, deleteBytes) => {
//     const [user] = await sql`UPDATE users SET storage_used = GREATEST(0, storage_used + ${deltaBytes}),
//     updated_at = NOW() WHERE id = ${userId} RETURNING storage_used`;

//     return user ? Number(user.storage_used) : null; 
// }

// // Remove share links associated aith given resource IDs.
// export const cleanupShareLinks = async (fileIds = [], folderIds = []) => {
//     if (fileIds.length === 0 && folderIds.length === 0) return;

//     const allIds = [...fileIds, ...folderIds];
//     await sql `DELETE FROm share_links WHERE resource_id = ANY(${allIds}::uuid[])`
// }

// // Soft delete a folder and all its contents (recursiv subfolders & files).
// export const softDeleteFolderHierarchy = async (folderId, ownerId) => {
//     const allFolderIds = await getFolderHierarchyIds(folderId, ownerId)
//     const now = new Date();

//     // Get all file iDs in hierarchy for share link cleanup
//     const files = await sql`
//     SELECT id FROM files WHERE folder_id = ANY(${allFolderIds}::uuid{}) AND owner_id = ${ownerId}
//     AND is_trashed = false`;

//     const fileIds = files.map((f)=> f.id)

//     await Promise.all([
//         sql`UPDATE folders SET is_trashed = true, trashed_at = ${now}, updated_at = NOW()
//         WHERE id = ANY(${allFolderIds}::uuid[]) AND owner_id = ${ownerId}`,
//         fileIds.length > 0 ? sql`
//         UPDATE files SET is_trashed = true, trashed_at = ${now}, updated_at = NOW()
//         WHERE id = ANY(${fileIds}::uuid[]) AND owner_id = ${ownerId}`
//         : Promise.resolve(),
//         cleanupShareLinks(fileIds, allFolderIds)
//     ])
// }


// // Restore a folder and all its contents (recursive subfolders & files).
// export const restoreFolderHierarchy = async (folderId, ownerId) => {
//     const allFolderIds = await getFolderHierarchyIds(folderId, ownerId)

//     await Promise.all([
//         sql`UPDATE folders SET is_trashed = false, trashed_at = NULL, updated_at = NOW()
//         WHERE id = ANY(${allFolderIds}:uuid[]) AND owner_id = ${ownerId}`,
//         sql`UPDATE files SET is_trashed = false, trashed_at = NULL, updated_at = NOW()
//         WHERE folder_id = ANY(${allFolderIds}::uuid[]) AND owner_id = ${ownerId}`
//     ])
// }

// // Permanently delete a folder and all its contents (recursive subfolders & files).
// export const permanentDeleteFolderHierarchy = async (folderId, ownerId) => {
//     const allFolderIds = await getFolderHierarchyIds(folderId, ownerId);

//     const files = await sql`SELECT id, s3_key, size FROM files WHERE folder_id = ANY(${allFolderIds}
//     ::uuid[]) AND owner_id = ${ownerId}`;

//     const s3Keys = files.map((f)=>f.s3_key);
//     const fileIds = files.map((f)=>f.id);
//     const totalFreedSize = files.reduce((acc, f)=> acc = Number(f.size), 0)

//     await Promise.all([
//         s3Keys.length > 0 ? deleteMultipleFromStorage(s3Keys) : Promise.resolve(),
//         cleanupShareLinks(fileIds, allFolderIds),
//         fileIds.length > 0 ?  sql`DELETE FROM files WHERE id = ANY(${fileIds}::uuid[])` : Promise.resolve(),
//         sql`DELETE FROM folders WHERE id = ANY(${allFolderIds}::uuid[])`
//     ])

//     if(totalFreedSize > 0){
//       await adjustUserStorage(ownerId, -totlFreedSize);
//     }
// }


// // Permanently delete a single file.
// export const permanentDeleteFileRecord = async (file, ownerId) => {
//     await Promise.all([deleteFromStorage(file.s3_key), cleanupShareLinks([file.id],[]), 
// sql`DELETE FROM files WHERE id = ${file.id}`])
// await adjustUserStorage(ownerId, -Number(file.size))
// }

// // Permanently empty user's trash bin.
// export const emptyTrashHierarchy = async (ownerId) => {
//     const [trashFiles, trashFolders] = await Promise.all([
//         sql`SELECT id, s3_key, size FROM files WHERE owner_id = ${ownerId} AND is_trashed = true`,
//         sql`SELECT id FROM folders WHERE owner_id = ${ownerId} AND is_trashed = true`,

//     ]);

//     const s3Keys = trashedFiles.map((f)=> f.s3_key)
//     const totalFreedBytes = trashedFiles.reduce((acc, f)=> acc + Number(f.size), 0);
//     const trashedFileIds = trashedFiles.map((f)=>f.id)
//     const trashedFolderIds = trashFolders.map((f)=>f.id)

//     await Promise.all([
//         s3Keys.length > 0 ? deleteMultipleFromStorage(s3Keys) : Promise.resolve(),
//         cleanupShareLinks(trashedFileIds, trashedFolderIds),
//         sql`DELETE FROM files WHERE owner_id = ${ownerId} AND is_trashed = true`,
//         sql`DELETE FROM folders WHERE owner_id = ${ownerId} AND is_trashed = true`,
//     ]);

//     if(totalFreedBytes > 0){
//         await adjustUserStorage(ownerId, -totalFreedBytes)
//     }
// }



import { sql } from "../config/db.js";

import {
    deleteFromStorage,
    deleteMultipleFromStorage
} from "../utils/s3Helper.js";


// ============================================
// GET ALL FOLDER HIERARCHY IDS
// ============================================

export const getFolderHierarchyIds = async (folderId, ownerId) => {
    const [rootFolder] = await sql`
        SELECT id
        FROM folders
        WHERE id = ${folderId}
        AND owner_id = ${ownerId}
    `;

    if (!rootFolder) {
        return [];
    }

    const descendants = await sql`
        SELECT id
        FROM folders
        WHERE owner_id = ${ownerId}
        AND ${folderId}::text = ANY(path::text[])
    `;

    return [
        rootFolder.id,
        ...descendants.map((folder) => folder.id)
            .filter((id) => id !== rootFolder.id)
    ];
};


// ============================================
// ADJUST USER STORAGE QUOTA
// Positive delta = upload
// Negative delta = delete
// ============================================

export const adjustUserStorage = async (userId, deltaBytes) => {
    const [user] = await sql`
        UPDATE users
        SET
            storage_used = GREATEST(
                0,
                storage_used + ${deltaBytes}
            ),
            updated_at = NOW()
        WHERE id = ${userId}
        RETURNING storage_used
    `;

    return user ? Number(user.storage_used) : null;
};


// ============================================
// CLEANUP SHARE LINKS
// ============================================

export const cleanupShareLinks = async (
    fileIds = [],
    folderIds = []
) => {
    if (fileIds.length === 0 && folderIds.length === 0) {
        return;
    }

    const allIds = [...fileIds, ...folderIds];

    await sql`
        DELETE FROM share_links
        WHERE resource_id = ANY(${allIds}::uuid[])
    `;
};


// ============================================
// SOFT DELETE FOLDER HIERARCHY
// ============================================

export const softDeleteFolderHierarchy = async (
    folderId,
    ownerId
) => {
    const allFolderIds = await getFolderHierarchyIds(
        folderId,
        ownerId
    );

    if (allFolderIds.length === 0) {
        throw new Error("Folder not found.");
    }

    const now = new Date();

    const files = await sql`
        SELECT id
        FROM files
        WHERE folder_id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
        AND is_trashed = false
    `;

    const fileIds = files.map((file) => file.id);

    // Update folders
    await sql`
        UPDATE folders
        SET
            is_trashed = true,
            trashed_at = ${now},
            updated_at = NOW()
        WHERE id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
    `;

    // Update files
    if (fileIds.length > 0) {
        await sql`
            UPDATE files
            SET
                is_trashed = true,
                trashed_at = ${now},
                updated_at = NOW()
            WHERE id = ANY(${fileIds}::uuid[])
            AND owner_id = ${ownerId}
        `;
    }

    // Remove associated share links
    await cleanupShareLinks(fileIds, allFolderIds);

    return {
        folderIds: allFolderIds,
        fileIds
    };
};


// ============================================
// RESTORE FOLDER HIERARCHY
// ============================================

export const restoreFolderHierarchy = async (
    folderId,
    ownerId
) => {
    const allFolderIds = await getFolderHierarchyIds(
        folderId,
        ownerId
    );

    if (allFolderIds.length === 0) {
        throw new Error("Folder not found.");
    }

    await sql`
        UPDATE folders
        SET
            is_trashed = false,
            trashed_at = NULL,
            updated_at = NOW()
        WHERE id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
    `;

    await sql`
        UPDATE files
        SET
            is_trashed = false,
            trashed_at = NULL,
            updated_at = NOW()
        WHERE folder_id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
    `;

    return {
        message: "Folder hierarchy restored successfully."
    };
};


// ============================================
// PERMANENTLY DELETE FOLDER HIERARCHY
// ============================================

export const permanentDeleteFolderHierarchy = async (
    folderId,
    ownerId
) => {
    const allFolderIds = await getFolderHierarchyIds(
        folderId,
        ownerId
    );

    if (allFolderIds.length === 0) {
        throw new Error("Folder not found.");
    }

    const files = await sql`
        SELECT id, s3_key, size
        FROM files
        WHERE folder_id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
    `;

    const s3Keys = files.map((file) => file.s3_key);
    const fileIds = files.map((file) => file.id);

    const totalFreedSize = files.reduce(
        (total, file) => total + Number(file.size || 0),
        0
    );

    // Delete objects from storage first
    if (s3Keys.length > 0) {
        await deleteMultipleFromStorage(s3Keys);
    }

    // Remove share links
    await cleanupShareLinks(fileIds, allFolderIds);

    // Delete file records
    if (fileIds.length > 0) {
        await sql`
            DELETE FROM files
            WHERE id = ANY(${fileIds}::uuid[])
            AND owner_id = ${ownerId}
        `;
    }

    // Delete folder records
    await sql`
        DELETE FROM folders
        WHERE id = ANY(${allFolderIds}::uuid[])
        AND owner_id = ${ownerId}
    `;

    // Update storage usage
    if (totalFreedSize > 0) {
        await adjustUserStorage(ownerId, -totalFreedSize);
    }

    return {
        deletedFolders: allFolderIds.length,
        deletedFiles: fileIds.length,
        freedStorage: totalFreedSize
    };
};


// ============================================
// PERMANENTLY DELETE SINGLE FILE
// ============================================

export const permanentDeleteFileRecord = async (
    file,
    ownerId
) => {
    // Delete S3 object
    await deleteFromStorage(file.s3_key);

    // Remove associated share links
    await cleanupShareLinks([file.id], []);

    // Delete database record
    const [deletedFile] = await sql`
        DELETE FROM files
        WHERE id = ${file.id}
        AND owner_id = ${ownerId}
        RETURNING id
    `;

    if (!deletedFile) {
        throw new Error("File not found or already deleted.");
    }

    // Free user's storage
    const updatedStorage = await adjustUserStorage(
        ownerId,
        -Number(file.size || 0)
    );

    return {
        message: "File permanently deleted.",
        storage_used: updatedStorage
    };
};


// ============================================
// EMPTY USER TRASH
// ============================================

export const emptyTrashHierarchy = async (ownerId) => {
    const [trashFiles, trashFolders] = await Promise.all([
        sql`
            SELECT id, s3_key, size
            FROM files
            WHERE owner_id = ${ownerId}
            AND is_trashed = true
        `,

        sql`
            SELECT id
            FROM folders
            WHERE owner_id = ${ownerId}
            AND is_trashed = true
        `
    ]);

    const s3Keys = trashFiles.map((file) => file.s3_key);

    const totalFreedBytes = trashFiles.reduce(
        (total, file) => total + Number(file.size || 0),
        0
    );

    const trashedFileIds = trashFiles.map((file) => file.id);
    const trashedFolderIds = trashFolders.map(
        (folder) => folder.id
    );

    // Delete S3 objects
    if (s3Keys.length > 0) {
        await deleteMultipleFromStorage(s3Keys);
    }

    // Cleanup share links
    await cleanupShareLinks(
        trashedFileIds,
        trashedFolderIds
    );

    // Delete trashed files
    await sql`
        DELETE FROM files
        WHERE owner_id = ${ownerId}
        AND is_trashed = true
    `;

    // Delete trashed folders
    await sql`
        DELETE FROM folders
        WHERE owner_id = ${ownerId}
        AND is_trashed = true
    `;

    // Update storage
    if (totalFreedBytes > 0) {
        await adjustUserStorage(
            ownerId,
            -totalFreedBytes
        );
    }

    return {
        deletedFiles: trashedFileIds.length,
        deletedFolders: trashedFolderIds.length,
        freedStorage: totalFreedBytes
    };
};

