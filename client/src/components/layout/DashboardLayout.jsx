
import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import CreateModalFolder from '../folders/CreateModalFolder';

const DashboardLayout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">

      {/* Sidebar */}
      <Sidebar
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        onCreateFolderClick={() => setIsCreateFolderOpen(true)}
      />

      {/* Main Workspace */}
      <div className="md:ml-64 min-h-screen flex flex-col">

        {/* Header */}
        <Header
          onMobileMenuToogle={() =>
            setIsMobileOpen(!isMobileOpen)
          }
        />

        {/* Page Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>

      </div>

      {/* Create Folder Modal */}
      <CreateModalFolder isOpen={isCreateFolderOpen} onClose={()=> setIsCreateFolderOpen(false)}/>
    </div>
  );
};

export default DashboardLayout;
