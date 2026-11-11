import React from 'react';
import { Outlet } from 'react-router-dom';
import NavBar from '@/components/NavBar';
import { Toolbar, Box } from '@mui/material';

/**
 * Layout used for all protected admin pages. It renders the NavBar at the top
 * and an Outlet for the child routes. The extra Toolbar adds spacing so page
 * content does not sit under the fixed AppBar.
 */
const Layout: React.FC = () => (
  <>
    <NavBar />
    {/* Add a dummy Toolbar to offset the fixed AppBar */}
    <Toolbar />
    <Box sx={{ p: 2 }}>
      <Outlet />
    </Box>
  </>
);

export default Layout;
