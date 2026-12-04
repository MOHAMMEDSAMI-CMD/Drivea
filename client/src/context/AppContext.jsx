

import { createContext, useContext, useState, useCallback, useEffect } from "react";
import api from "../assets/api";
import toast from "react-hot-toast";

const AppContext = createContext();

const ROOT_BREADCRUMB = [{ id: null, name: "My Drive" }];

const getErrMsg = (err, fallback) =>
    err.response?.data?.error || err.response?.data?.message || fallback;

export const AppProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    // Upload Global State
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);

    // Drive View State
    const [currentFolderId, setCurrentFolderId] = useState(null);
    const [breadcrumbs, setBreadcrumbs] = useState(ROOT_BREADCRUMB);
    const [folders, setFolders] = useState([]);
    const [files, setFiles] = useState([]);
    const [isDriveLoading, setIsDriveLoading] = useState(false);

    // Filter & Sort State
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState("name_asc");

    // Clear Drive Data
    const clearDriveData = useCallback(() => {
        setFolders([]);
        setFiles([]);
        setCurrentFolderId(null);
        setBreadcrumbs(ROOT_BREADCRUMB);
        setSearchQuery("");
        setSortBy("name_asc");
    }, []);

    // Refresh User Profile
    const refreshUser = useCallback(async () => {
        try {
            const { data } = await api.get("/api/auth/me");
            setUser(data.user);
            return data.user;
        } catch (error) {
            setUser(null);
            clearDriveData();
            return null;
        }
    }, [clearDriveData]);

    // Check Auth Status on App Load
    useEffect(() => {
        refreshUser().finally(() => setIsLoading(false));
    }, [refreshUser]);

    // Auth Actions Helper
    const authAction = async (requestFunc, successMsg, errorFallback) => {
        try {
            const { data } = await requestFunc();

            setUser(data.user);
            clearDriveData();

            if (successMsg) toast.success(successMsg);

            return true;
        } catch (error) {
            console.error("Authentication Error:", error);
            toast.error(getErrMsg(error, errorFallback));
            return false;
        }
    };

    // Login
    const login = (email, password) => {
        return authAction(
            () => api.post("/api/auth/login", { email, password }),
            "Welcome back",
            "Login failed"
        );
    };

    // Register
    const register = (name, email, password) => {
        return authAction(
            () => api.post("/api/auth/register", { name, email, password }),
            "Account created successfully",
            "Registration failed"
        );
    };

    // Logout
    const logout = async () => {
        try {
            await api.post("/api/auth/logout");

            setUser(null);
            clearDriveData();

            toast.success("Logged out successfully");
        } catch (error) {
            console.error("Logout Error:", error);
            toast.error(getErrMsg(error, "Logout failed"));
        }
    };

    // Fetch Drive Content
    const fetchDriveContent = useCallback(
        async (
            folderId = currentFolderId,
            search = searchQuery,
            sort = sortBy
        ) => {
            if (!user) return;

            setIsDriveLoading(true);

            try {
                const parentParam = folderId || "null";

                const [folderRes, fileRes, detailRes] = await Promise.all([
                    api.get("/api/folders", {
                        params: { parent_id: parentParam }
                    }),

                    api.get("/api/files", {
                        params: {
                            folder_id: parentParam,
                            search,
                            sort
                        }
                    }),

                    folderId
                        ? api.get(`/api/folders/${folderId}`)
                        : Promise.resolve(null)
                ]);

                setCurrentFolderId(folderId);

                setFolders(folderRes.data.folders || []);
                setFiles(fileRes.data.files || []);

                setBreadcrumbs(
                    detailRes?.data?.breadcrumbs || ROOT_BREADCRUMB
                );
            } catch (error) {
                console.error("Drive Error:", error);
                toast.error(
                    getErrMsg(error, "Error loading drive contents")
                );
            } finally {
                setIsDriveLoading(false);
            }
        },
        [user, currentFolderId, searchQuery, sortBy]
    );

    const value = {
        user,
        setUser,
        login,
        register,
        logout,

        isLoading,
        isAuthenticated: !!user,

        isUploading,
        setIsUploading,
        uploadProgress,
        setUploadProgress,

        refreshUser,

        currentFolderId,
        setCurrentFolderId,

        breadcrumbs,
        folders,
        setFolders,
        files,
        setFiles,

        isDriveLoading,
        fetchDriveContent,

        searchQuery,
        setSearchQuery,

        sortBy,
        setSortBy
    };

    return (
        <AppContext.Provider value={value}>
            {children}
        </AppContext.Provider>
    );
};

export const useApp = () => useContext(AppContext);
