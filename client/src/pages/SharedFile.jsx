// import {
//   Trash2Icon,
//   UserIcon,
//   UsersIcon,
//   CopyIcon,
//   ExternalLinkIcon,
// } from 'lucide-react';

// import React, { useEffect, useState } from 'react';
// import { EmptyState } from '../components/ui/EmptyState';
// import { Spinner } from '../components/ui/Spinner';
// import { getFileIcon } from '../assets/assets';
// import { format } from 'date-fns';
// import api from '../assets/api';
// import toast from 'react-hot-toast';
// import { ConfirmDialog } from '../components/ui/ConfirmDialog';

// const SharedFile = () => {
//   const [shares, setShares] = useState([]);
//   const [isLoading, setIsLoading] = useState(false);

//   const [selectedShare, setSelectedShare] = useState(null);
//   const [deletingShare, setDeletingShare] = useState(null);
//   const [copiedToken, setCopiedToken] = useState(null);

//   // Fetch all shared links
//   const fetchShares = async () => {
//     setIsLoading(true);

//     try {
//       const { data } = await api.get('/api/shares');
//       setShares(data.share_links || []);
//     } catch (error) {
//       toast.error(
//         error.response?.data?.error || 'Error loading shared links.'
//       );
//     } finally {
//       setIsLoading(false);
//     }
//   };

//   useEffect(() => {
//     fetchShares();
//   }, []);

//   // Copy share link
//   const handleCopy = async (share) => {
//     try {
//       const token = share.token || share.share_token;

//       if (!token) {
//         toast.error('Invalid share token.');
//         return;
//       }

//       const shareUrl = `${window.location.origin}/share/${token}`;

//       await navigator.clipboard.writeText(shareUrl);

//       setCopiedToken(token);
//       toast.success('Share link copied!');

//       setTimeout(() => {
//         setCopiedToken(null);
//       }, 2000);

//     } catch (error) {
//       toast.error('Unable to copy link.');
//     }
//   };

//   // Open delete confirmation
//   const handleDeleteClick = (share) => {
//     setSelectedShare(share);
//   };

//   // Confirm delete share link
//   const handleDelete = async () => {
//     if (!selectedShare) return;

//     const id = selectedShare.id || selectedShare._id;

//     if (!id) {
//       toast.error('Invalid share link ID.');
//       return;
//     }

//     setDeletingShare(id);

//     try {
//       await api.delete(`/api/shares/${id}`);

//       setShares((prev) =>
//         prev.filter((item) => (item.id || item._id) !== id)
//       );

//       toast.success('Share link deleted.');
//       setSelectedShare(null);

//     } catch (error) {
//       toast.error(
//         error.response?.data?.error || 'Error deleting share link.'
//       );
//     } finally {
//       setDeletingShare(null);
//     }
//   };

//   return (
//     <div className="space-y-6">

//       {/* Page Header */}
//       <div className="flex items-center gap-3">
//         <div className="p-2.5 rounded-xl bg-orange-50 text-orange-600 border border-orange-100">
//           <UserIcon className="size-5" />
//         </div>

//         <div>
//           <h2 className="text-xl font-medium text-slate-900">
//             Shared Links
//           </h2>

//           <p className="text-xs font-medium text-slate-500">
//             Share links you have created
//           </p>
//         </div>
//       </div>

//       {/* Page Content */}
//       {isLoading ? (
//         <div className="py-20 flex justify-center">
//           <Spinner size="lg" className="text-orange-600" />
//         </div>
//       ) : shares.length === 0 ? (
//         <EmptyState
//           title="No shared links yet"
//           description="Links you generate for sharing files and folders will appear here."
//           icon={UsersIcon}
//         />
//       ) : (
//         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

//           {shares.map((share) => {
//             const id = share.id || share._id;
//             const token = share.token || share.share_token;

//             return (
//               <div
//                 key={id}
//                 className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
//               >

//                 {/* Card Top */}
//                 <div>
//                   <div className="flex items-start justify-between gap-2">

//                     <div className="flex items-center gap-2.5 min-w-0 pr-2">
//                       {getFileIcon(share.resource?.mime_type)}

//                       <h4 className="text-sm font-semibold text-slate-900 truncate">
//                         {share.resource?.name || 'Shared Item'}
//                       </h4>
//                     </div>

//                     <button
//                       onClick={() => handleDeleteClick(share)}
//                       disabled={deletingShare === id}
//                       className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0 disabled:opacity-50"
//                       title="Delete Share Link"
//                     >
//                       {deletingShare === id ? (
//                         <Spinner size="sm" />
//                       ) : (
//                         <Trash2Icon className="size-4" />
//                       )}
//                     </button>

//                   </div>

//                   <div className="text-xs text-slate-500 space-y-1 mt-3">

//                     <p>
//                       Access:{' '}
//                       <span className="text-slate-800 font-medium">
//                         Anyone with link
//                       </span>
//                     </p>

//                     <p>
//                       Views:{' '}
//                       <span className="text-slate-800 font-medium">
//                         {share.access_count ?? 0}
//                       </span>
//                     </p>

//                     <p>
//                       Created:{' '}
//                       <span className="text-slate-800 font-medium">
//                         {share.created_at
//                           ? format(new Date(share.created_at), 'MMM d, yyyy')
//                           : 'Unknown'}
//                       </span>
//                     </p>

//                   </div>
//                 </div>

//                 {/* Card Bottom */}
//                 <div className="flex items-center gap-2 pt-3 border-t border-slate-100">

//                   <button
//                     onClick={() => handleCopy(share)}
//                     className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 py-2 text-xs font-medium transition"
//                   >
//                     <CopyIcon className="size-3.5" />
//                     {copiedToken === token ? 'Copied!' : 'Copy Link'}
//                   </button>

//                   <button
//                     onClick={() =>
//                       window.open(
//                         `/share/${token}`,
//                         '_blank',
//                         'noopener,noreferrer'
//                       )
//                     }
//                     className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
//                     title="Open Share Link"
//                   >
//                     <ExternalLinkIcon className="size-4" />
//                   </button>

//                 </div>

//               </div>
//             );
//           })}

//         </div>
//       )}

//       {/* Confirm Delete Share Link Dialog */}
//       <ConfirmDialog
//         isOpen={!!selectedShare}
//         onClose={() => {
//           if (!deletingShare) setSelectedShare(null);
//         }}
//         onConfirm={handleDelete}
//         title={`Delete share link for ${
//           selectedShare?.resource?.name || 'this item'
//         }?`}
//         message="Anyone who currently has the link will no longer be able to access the shared file or folder."
//         confirmText="Delete Link"
//         isLoading={!!deletingShare}
//       />

//     </div>
//   );
// };

// export default SharedFile;




import {
  Trash2Icon,
  UserIcon,
  UsersIcon,
  CopyIcon,
  ExternalLinkIcon,
} from 'lucide-react';

import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { getFileIcon } from '../assets/assets';
import { format } from 'date-fns';
import api from '../assets/api';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const SharedFile = () => {
  const [shares, setShares] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [selectedShare, setSelectedShare] = useState(null);
  const [deletingShare, setDeletingShare] = useState(null);
  const [copiedToken, setCopiedToken] = useState(null);

  // Fetch all shared links
  const fetchShares = async () => {
    setIsLoading(true);

    try {
      const { data } = await api.get('/api/shares');
      setShares(data.share_links || []);
    } catch (error) {
      toast.error(
        error.response?.data?.error || 'Error loading shared links.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchShares();
  }, []);

  // Copy share link
  const handleCopy = async (share) => {
    try {
      const token = share.token || share.share_token;

      if (!token) {
        toast.error('Invalid share token.');
        return;
      }

      const shareUrl = `${window.location.origin}/s/${token}`;

      await navigator.clipboard.writeText(shareUrl);

      setCopiedToken(token);
      toast.success('Share link copied!');

      setTimeout(() => {
        setCopiedToken(null);
      }, 2000);

    } catch (error) {
      toast.error('Unable to copy link.');
    }
  };

  // Open delete confirmation
  const handleDeleteClick = (share) => {
    setSelectedShare(share);
  };

  // Confirm delete share link
  const handleDelete = async () => {
    if (!selectedShare) return;

    const id = selectedShare.id || selectedShare._id;

    if (!id) {
      toast.error('Invalid share link ID.');
      return;
    }

    setDeletingShare(id);

    try {
      await api.delete(`/api/shares/${id}`);

      setShares((prev) =>
        prev.filter((item) => (item.id || item._id) !== id)
      );

      toast.success('Share link deleted.');
      setSelectedShare(null);

    } catch (error) {
      toast.error(
        error.response?.data?.error || 'Error deleting share link.'
      );
    } finally {
      setDeletingShare(null);
    }
  };

  return (
    <div className="space-y-6">

      {/* Page Header */}
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-orange-50 text-orange-600 border border-orange-100">
          <UserIcon className="size-5" />
        </div>

        <div>
          <h2 className="text-xl font-medium text-slate-900">
            Shared Links
          </h2>

          <p className="text-xs font-medium text-slate-500">
            Share links you have created
          </p>
        </div>
      </div>

      {/* Page Content */}
      {isLoading ? (
        <div className="py-20 flex justify-center">
          <Spinner size="lg" className="text-orange-600" />
        </div>
      ) : shares.length === 0 ? (
        <EmptyState
          title="No shared links yet"
          description="Links you generate for sharing files and folders will appear here."
          icon={UsersIcon}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

          {shares.map((share) => {
            const id = share.id || share._id;
            const token = share.token || share.share_token;

            return (
              <div
                key={id}
                className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between"
              >

                {/* Card Top */}
                <div>
                  <div className="flex items-start justify-between gap-2">

                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      {getFileIcon(share.resource?.mime_type)}

                      <h4 className="text-sm font-semibold text-slate-900 truncate">
                        {share.resource?.name || 'Shared Item'}
                      </h4>
                    </div>

                    <button
                      onClick={() => handleDeleteClick(share)}
                      disabled={deletingShare === id}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0 disabled:opacity-50"
                      title="Delete Share Link"
                    >
                      {deletingShare === id ? (
                        <Spinner size="sm" />
                      ) : (
                        <Trash2Icon className="size-4" />
                      )}
                    </button>

                  </div>

                  <div className="text-xs text-slate-500 space-y-1 mt-3">

                    <p>
                      Access:{' '}
                      <span className="text-slate-800 font-medium">
                        Anyone with link
                      </span>
                    </p>

                    <p>
                      Views:{' '}
                      <span className="text-slate-800 font-medium">
                        {share.access_count ?? 0}
                      </span>
                    </p>

                    <p>
                      Created:{' '}
                      <span className="text-slate-800 font-medium">
                        {share.created_at
                          ? format(new Date(share.created_at), 'MMM d, yyyy')
                          : 'Unknown'}
                      </span>
                    </p>

                  </div>
                </div>

                {/* Card Bottom */}
                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">

                  <button
                    onClick={() => handleCopy(share)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 py-2 text-xs font-medium transition"
                  >
                    <CopyIcon className="size-3.5" />
                    {copiedToken === token ? 'Copied!' : 'Copy Link'}
                  </button>

                  <button
                    onClick={() =>
                      window.open(
                        `/s/${token}`,
                        '_blank',
                        'noopener,noreferrer'
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    title="Open Share Link"
                  >
                    <ExternalLinkIcon className="size-4" />
                  </button>

                </div>

              </div>
            );
          })}

        </div>
      )}

      {/* Confirm Delete Share Link Dialog */}
      <ConfirmDialog
        isOpen={!!selectedShare}
        onClose={() => {
          if (!deletingShare) setSelectedShare(null);
        }}
        onConfirm={handleDelete}
        title={`Delete share link for ${
          selectedShare?.resource?.name || 'this item'
        }?`}
        message="Anyone who currently has the link will no longer be able to access the shared file or folder."
        confirmText="Delete Link"
        isLoading={!!deletingShare}
      />

    </div>
  );
};

export default SharedFile;

