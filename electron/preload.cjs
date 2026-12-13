const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('desktopRuntime', {
  isDesktopApp: true,
  platform: process.platform,
});
