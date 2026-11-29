
import React, { useEffect, useState } from 'react';
import { useDrive } from '../../hooks/useDrive';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

const RenameModel = ({ item, isOpen, onClose }) => {
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { renameItem } = useDrive();

  useEffect(() => {
    if (isOpen && item) {
      setName(item.name || '');
    }
  }, [item, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!item) {
      console.error('Rename item is missing:', item);
      return;
    }

    if (!name.trim()) return;

    setIsLoading(true);

    try {
      const success = await renameItem(item, name.trim());

      if (success) {
        onClose();
      }
    } catch (error) {
      console.error('Rename error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Rename ${item?.item_type === 'folder' ? 'Folder' : 'File'}`}
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Input
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
        />

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            variant="ghost"
            onClick={onClose}
            type="button"
            disabled={isLoading}
          >
            Cancel
          </Button>

          <Button
            variant="primary"
            isLoading={isLoading}
            disabled={!name.trim() || !item || isLoading}
            type="submit"
          >
            Rename
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default RenameModel;
