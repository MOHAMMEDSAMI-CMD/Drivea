import React, { useEffect, useState } from 'react'
import Breadcrumbs from '../components/layout/Breadcrumbs'
import FileGrid from '../components/files/FileGrid'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { useDrive } from '../hooks/useDrive'
import FilePreview from '../components/files/FilePreview'
import ShareModel from '../components/files/ShareModel'
import RenameModel from '../components/files/RenameModel'
import MoveModel from '../components/files/MoveModel'
import {ConfirmDialog} from '../components/ui/ConfirmDialog'

const Drive = () => {

  const navigate = useNavigate()
  const { folderId } = useParams()
  const {fetchDriveContent, setCurrentFolderId} = useApp() 
  const {deleteItem : removeDriveItem} = useDrive()

 

  // Active item models
  const [previewFile, setPreviewFile] = useState(null)
  const [shareItem, setShareItem] = useState(null)
  const [renameItem, setRenameItem] = useState(null)
  const [moveItem, setMoveItem] = useState(null)
  const [deleteItem, setDeleteItem] = useState(null)

    useEffect(()=>{
    const id = folderId || null;
    setCurrentFolderId(id)
    fetchDriveContent(id)
  },[folderId, fetchDriveContent, setCurrentFolderId])

  const handleConfirmDelete = async ()=>{
    if(!deleteItem) return;
    await removeDriveItem(deleteItem)
    setDeleteItem(null)
  }

  return (
    <div className='space-y-4'>

      {/* Breadcrumbs */}
      <Breadcrumbs/>

      {/* Folders & Files */}
      <FileGrid
      onFolderClick={(folder)=>navigate(`/drive/${folder.id}`)}
      onPreviewFile={setPreviewFile} 
      onShareItem={setShareItem}
      onRenameItem={setRenameItem}
      onMoveItem={setMoveItem}
      onDeleteItem={setDeleteItem}
      />

      {/* Models */}
      {previewFile && <FilePreview file={previewFile} onClose={()=> setPreviewFile(null)}/>}
        {shareItem && <ShareModel item={shareItem} isOpen={!!shareItem} onClose={()=> setShareItem(null)}/>}
        {renameItem && <RenameModel item={renameItem} isOpen={!!renameItem} onClose={()=> setRenameItem(null)}/>}
        {moveItem && <MoveModel item={moveItem} isOpen={!!moveItem} onClose={()=> setMoveItem(null)}/>}
        {deleteItem && (
          <ConfirmDialog
          isOpen={!!deleteItem}
          onClose={()=> setDeleteItem(null)}
          onConfirm={handleConfirmDelete}
          title={`Move ${deleteItem.name} to Trash?`}
          message='You can restore this item from Trash at any time.'
          confirmText='Move to Trash'
          />
        )}

    </div>
  )
}

export default Drive